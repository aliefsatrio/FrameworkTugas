import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Publisher } from './entities/publishers-entity.js';
import { CreatePublisherDto } from './dto/create-publishers.dto.js';

@Injectable()
export class PublishersService {
  constructor(
    @InjectRepository(Publisher)
    private readonly publisherRepository: Repository<Publisher>,
  ) {}

  // Ambil semua data penerbit
  async findAll(): Promise<Publisher[]> {
    return this.publisherRepository.find();
  }

  // Cari detail penerbit berdasarkan ID
  async findOne(id: string): Promise<Publisher> {
    const publisher = await this.publisherRepository.findOne({ where: { id } });

    if (!publisher) {
      throw new NotFoundException(`Penerbit dengan ID ${id} tidak ditemukan`);
    }

    return publisher;
  }

  // Simpan penerbit baru
  async create(createPublisherDto: CreatePublisherDto): Promise<Publisher> {
    const newPublisher = this.publisherRepository.create(createPublisherDto);
    return await this.publisherRepository.save(newPublisher);
  }

  // Perbarui data penerbit berdasarkan ID
  async update(id: string, updatePublisherDto: CreatePublisherDto): Promise<Publisher> {
    const publisher = await this.findOne(id);
    Object.assign(publisher, updatePublisherDto);
    return await this.publisherRepository.save(publisher);
  }

  // Hapus penerbit berdasarkan ID
  async remove(id: string): Promise<{ message: string }> {
    const publisher = await this.findOne(id);
    await this.publisherRepository.remove(publisher);

    return { message: `Penerbit dengan ID ${id} berhasil dihapus` };
  }
}