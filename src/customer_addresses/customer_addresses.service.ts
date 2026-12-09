import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Users } from '../users/entities/user.entity.js';
import { CustomerAddress } from './entities/customer-address.entity.js';
import { CreateCustomerAddressDto } from './dto/customer-address.dto.js';

@Injectable()
export class CustomerAddressesService {
  constructor(
    @InjectRepository(CustomerAddress)
    private readonly addressRepository: Repository<CustomerAddress>,
    @InjectRepository(Users)
    private readonly userRepository: Repository<Users>,
  ) {}

  // Validasi keberadaan pelanggan sebelum memproses alamat
  private async ensureCustomerExists(customerId: string): Promise<void> {
    const customer = await this.userRepository.findOneBy({ id: customerId });
    if (!customer) {
      throw new NotFoundException(`Pelanggan dengan ID ${customerId} tidak ditemukan`);
    }
  }

  // Ambil semua alamat diurutkan dari yang terbaru
  async findAll(): Promise<CustomerAddress[]> {
    return this.addressRepository.find({ order: { createdAt: 'DESC' } });
  }

  // Ambil satu alamat berdasarkan ID
  async findOne(id: string): Promise<CustomerAddress> {
    const address = await this.addressRepository.findOne({ where: { id } });

    if (!address) {
      throw new NotFoundException(`Alamat dengan ID ${id} tidak ditemukan`);
    }

    return address;
  }

  // Tambah alamat baru pelanggan
  async create(dto: CreateCustomerAddressDto): Promise<CustomerAddress> {
    await this.ensureCustomerExists(dto.customerId);

    const newAddress = this.addressRepository.create(dto);
    return await this.addressRepository.save(newAddress);
  }

  // Perbarui data alamat berdasarkan ID
  async update(id: string, dto: CreateCustomerAddressDto): Promise<CustomerAddress> {
    const address = await this.findOne(id);
    await this.ensureCustomerExists(dto.customerId);

    Object.assign(address, dto);
    return await this.addressRepository.save(address);
  }

  // Hapus alamat berdasarkan ID
  async remove(id: string): Promise<{ message: string }> {
    const address = await this.findOne(id);
    await this.addressRepository.remove(address);

    return { message: `Alamat dengan ID ${id} berhasil dihapus` };
  }
}