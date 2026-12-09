import {BadRequestException, Injectable, NotFoundException} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Book } from '../books/entities/book-entity.js';
import { OrderStatus } from '../config/enum.js';
import { Users } from '../users/entities/user.entity.js';
import { OrderItem } from '../order_items/entities/order-item.entity.js';
import { CreateOrderDto } from './dto/create-orders.dto.js';
import { Order } from './entities/oders-entity.js';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    private readonly dataSource: DataSource,
  ) {}

  // Ambil semua order beserta item dan buku (relasi customer dikecualikan demi keamanan password)
  async findAll(): Promise<Order[]> {
    return await this.orderRepository.find({
      relations: { items: { book: true } },
      order: { createdAt: 'DESC' },
    });
  }

  // Cari detail order berdasarkan ID
  async findById(id: string): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: { items: { book: true } },
    });

    if (!order) {
      throw new NotFoundException(`Order ${id} tidak ditemukan`);
    }

    return order;
  }

  // Buat order beserta item dan kurangi stok buku secara atomik dalam transaksi
  async create(orderData: CreateOrderDto): Promise<Order> {
    return await this.dataSource.transaction(async (manager) => {
      // Validasi keberadaan pelanggan
      const customer = await manager.findOneBy(Users, {
        id: orderData.customerId,
      });
      if (!customer) {
        throw new NotFoundException(
          `Customer ${orderData.customerId} tidak ditemukan`,
        );
      }

      // Akumulasi jumlah pembelian per bookId
      const requestedQuantities = new Map<string, number>();
      for (const item of orderData.items) {
        requestedQuantities.set(
          item.bookId,
          (requestedQuantities.get(item.bookId) ?? 0) + item.quantity,
        );
      }

      // Lock baris buku dengan urutan terurut untuk mencegah deadlock, lalu cek stok
      const books = new Map<string, Book>();
      for (const [bookId, quantity] of [...requestedQuantities].sort(
        ([a], [b]) => a.localeCompare(b),
      )) {
        const book = await manager.findOne(Book, {
          where: { id: bookId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!book) {
          throw new NotFoundException(`Buku ${bookId} tidak ditemukan`);
        }
        if (!book.isAvailable) {
          throw new BadRequestException(`Buku ${bookId} tidak tersedia`);
        }
        if (book.stock < quantity) {
          throw new BadRequestException(`Stok buku ${bookId} tidak cukup`);
        }

        books.set(bookId, book);
      }

      // Simpan data utama order
      const order = manager.create(Order, {
        customerId: orderData.customerId,
        orderNumber: orderData.orderNumber,
        status: OrderStatus.PENDING,
        totalAmount: 0,
        shippingRecipientName: orderData.shippingRecipientName,
        shippingPhone: orderData.shippingPhone,
        shippingAddress: orderData.shippingAddress,
        shippingCity: orderData.shippingCity,
        shippingPostalCode: orderData.shippingPostalCode,
      });
      const savedOrder = await manager.save(Order, order);

      // Buat detail item order dengan snapshot harga saat ini
      let totalAmountInCents = 0;
      const orderItems = orderData.items.map((item) => {
        const book = books.get(item.bookId);
        if (!book) {
          throw new NotFoundException(`Buku ${item.bookId} tidak ditemukan`);
        }

        const priceInCents = Math.round(Number(book.price) * 100);
        const subtotalInCents = priceInCents * item.quantity;
        totalAmountInCents += subtotalInCents;

        return manager.create(OrderItem, {
          orderId: savedOrder.id,
          bookId: book.id,
          quantity: item.quantity,
          price: priceInCents / 100,
          subtotal: subtotalInCents / 100,
        });
      });

      const savedItems = await manager.save(OrderItem, orderItems);

      // Kurangi stok masing-masing buku
      for (const [bookId, quantity] of requestedQuantities) {
        const book = books.get(bookId);
        if (!book) {
          throw new NotFoundException(`Buku ${bookId} tidak ditemukan`);
        }

        book.stock -= quantity;
        await manager.save(Book, book);
      }

      // Simpan total nominal order
      savedOrder.totalAmount = totalAmountInCents / 100;
      savedOrder.items = savedItems;
      return await manager.save(Order, savedOrder);
    });
  }

  // Perbarui order beserta item dan hitung ulang stok buku dalam transaksi
  async update(id: string, updateOrder: CreateOrderDto): Promise<Order> {
    return await this.dataSource.transaction(async (manager) => {
      // Muat data order lama beserta itemnya
      const existingOrder = await manager.findOne(Order, {
        where: { id },
        relations: { items: true },
      });
      if (!existingOrder) {
        throw new NotFoundException(`Order ${id} tidak ditemukan`);
      }

      // Validasi keberadaan pelanggan
      const customer = await manager.findOneBy(Users, {
        id: updateOrder.customerId,
      });
      if (!customer) {
        throw new NotFoundException(
          `Customer ${updateOrder.customerId} tidak ditemukan`,
        );
      }

      // Hitung selisih kebutuhan stok antara item lama dan item baru
      const oldQuantities = new Map<string, number>();
      for (const item of existingOrder.items ?? []) {
        oldQuantities.set(
          item.bookId,
          (oldQuantities.get(item.bookId) ?? 0) + item.quantity,
        );
      }

      const newQuantities = new Map<string, number>();
      for (const item of updateOrder.items) {
        newQuantities.set(
          item.bookId,
          (newQuantities.get(item.bookId) ?? 0) + item.quantity,
        );
      }

      // Lock seluruh ID buku yang terdampak secara terurut untuk menghindari deadlock
      const allBookIds = [
        ...new Set([...oldQuantities.keys(), ...newQuantities.keys()]),
      ].sort((a, b) => a.localeCompare(b));

      const books = new Map<string, Book>();
      for (const bookId of allBookIds) {
        const book = await manager.findOne(Book, {
          where: { id: bookId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!book) {
          if (newQuantities.has(bookId)) {
            throw new NotFoundException(`Buku ${bookId} tidak ditemukan`);
          }
          continue;
        }

        books.set(bookId, book);
      }

      // Pulihkan stok dari item sebelum pembaruan
      for (const [bookId, oldQty] of oldQuantities) {
        const book = books.get(bookId);
        if (book) {
          book.stock += oldQty;
        }
      }

      // Cek ketersediaan lalu kurangi stok sesuai item terbaru
      for (const [bookId, newQty] of newQuantities) {
        const book = books.get(bookId);
        if (!book) {
          throw new NotFoundException(`Buku ${bookId} tidak ditemukan`);
        }
        if (!book.isAvailable) {
          throw new BadRequestException(`Buku ${bookId} tidak tersedia`);
        }
        if (book.stock < newQty) {
          throw new BadRequestException(`Stok buku ${bookId} tidak cukup`);
        }

        book.stock -= newQty;
      }

      // Simpan pembaruan stok ke database
      for (const book of books.values()) {
        await manager.save(Book, book);
      }

      // Ganti daftar item lama dengan item baru
      await manager.delete(OrderItem, { orderId: id });

      let totalAmountInCents = 0;
      const newOrderItems = updateOrder.items.map((item) => {
        const book = books.get(item.bookId);
        if (!book) {
          throw new NotFoundException(`Buku ${item.bookId} tidak ditemukan`);
        }

        const priceInCents = Math.round(Number(book.price) * 100);
        const subtotalInCents = priceInCents * item.quantity;
        totalAmountInCents += subtotalInCents;

        return manager.create(OrderItem, {
          orderId: id,
          bookId: book.id,
          quantity: item.quantity,
          price: priceInCents / 100,
          subtotal: subtotalInCents / 100,
        });
      });

      const savedItems = await manager.save(OrderItem, newOrderItems);

      // Update metadata header order
      existingOrder.customerId = updateOrder.customerId;
      existingOrder.orderNumber = updateOrder.orderNumber;
      existingOrder.status = updateOrder.status ?? existingOrder.status;
      existingOrder.shippingRecipientName = updateOrder.shippingRecipientName;
      existingOrder.shippingPhone = updateOrder.shippingPhone;
      existingOrder.shippingAddress = updateOrder.shippingAddress;
      existingOrder.shippingCity = updateOrder.shippingCity;
      existingOrder.shippingPostalCode = updateOrder.shippingPostalCode;
      existingOrder.totalAmount = totalAmountInCents / 100;
      existingOrder.items = savedItems;

      return await manager.save(Order, existingOrder);
    });
  }

  // Hapus order sekaligus kembalikan stok buku dalam transaksi
  async remove(id: string): Promise<{ message: string; deletedId: string }> {
    return await this.dataSource.transaction(async (manager) => {
      const existingOrder = await manager.findOne(Order, {
        where: { id },
        relations: { items: true },
      });

      if (!existingOrder) {
        throw new NotFoundException(`Order ${id} tidak ditemukan`);
      }

      const restoreQuantities = new Map<string, number>();
      for (const item of existingOrder.items ?? []) {
        restoreQuantities.set(
          item.bookId,
          (restoreQuantities.get(item.bookId) ?? 0) + item.quantity,
        );
      }

      for (const [bookId, quantity] of [...restoreQuantities].sort(
        ([a], [b]) => a.localeCompare(b),
      )) {
        const book = await manager.findOne(Book, {
          where: { id: bookId },
          lock: { mode: 'pessimistic_write' },
        });

        if (book) {
          book.stock += quantity;
          await manager.save(Book, book);
        }
      }

      await manager.delete(OrderItem, { orderId: id });
      await manager.delete(Order, id);

      return {
        message: `Order ${id} berhasil dihapus`,
        deletedId: id,
      };
    });
  }
}