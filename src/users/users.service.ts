import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, scryptSync } from 'node:crypto';
import { Repository } from 'typeorm';
import { Users } from './entities/user.entity.js';
import { CreateUserDto } from './dto/create-user.dto.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(Users)
    private readonly userRepository: Repository<Users>,
  ) {}

  // Kolom yang aman dikembalikan ke client tanpa menyertakan password
  private readonly safeColumns = {
    id: true,
    nama: true,
    email: true,
    phone: true,
    alamat: true,
    createdAt: true,
    updatedAt: true,
  } as const;

  // Hash password dengan algoritma scrypt dan salt acak sebelum disimpan
  private hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
  }

  // Ambil daftar semua pengguna
  async findAll() {
    return this.userRepository.find({ select: this.safeColumns });
  }

  // Ambil profil pengguna berdasarkan ID
  async findOne(id: string) {
    const user = await this.userRepository.findOne({
      where: { id },
      select: this.safeColumns,
    });

    if (!user) {
      throw new NotFoundException(`Pengguna dengan ID ${id} tidak ditemukan`);
    }

    return user;
  }

  // Registrasi atau tambah pengguna baru
  async create(createUserDto: CreateUserDto) {
    const existing = await this.userRepository.findOneBy({
      email: createUserDto.email,
    });
    if (existing) {
      throw new ConflictException('Email sudah terdaftar');
    }

    const newUser = this.userRepository.create({
      ...createUserDto,
      password: this.hashPassword(createUserDto.password),
    });
    const saved = await this.userRepository.save(newUser);

    return this.findOne(saved.id);
  }

  // Perbarui data pengguna berdasarkan ID
  async update(id: string, updateUserDto: CreateUserDto) {
    const user = await this.userRepository.findOneBy({ id });
    if (!user) {
      throw new NotFoundException(`Pengguna dengan ID ${id} tidak ditemukan`);
    }

    if (updateUserDto.email !== user.email) {
      const duplicate = await this.userRepository.findOneBy({
        email: updateUserDto.email,
      });
      if (duplicate) {
        throw new ConflictException('Email sudah terdaftar');
      }
    }

    Object.assign(user, updateUserDto, {
      password: this.hashPassword(updateUserDto.password),
    });
    await this.userRepository.save(user);

    return this.findOne(id);
  }

  // Soft delete pengguna menggunakan kolom deleted_at
  async remove(id: string): Promise<{ message: string }> {
    const user = await this.userRepository.findOneBy({ id });
    if (!user) {
      throw new NotFoundException(`Pengguna dengan ID ${id} tidak ditemukan`);
    }

    await this.userRepository.softRemove(user);

    return { message: `Pengguna dengan ID ${id} berhasil dihapus` };
  }
}