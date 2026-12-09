import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Permissions } from './entities/permissions.entity.js';
import { CreatePermissionsDto } from './dto/create_permissions.dto.js';

@Injectable()
export class PermissionsService {
  constructor(
    @InjectRepository(Permissions)
    private readonly permissionRepository: Repository<Permissions>,
  ) {}

  // Ambil seluruh daftar permission terurut berdasarkan nama
  async findAll(): Promise<Permissions[]> {
    return this.permissionRepository.find({ order: { name: 'ASC' } });
  }

  // Ambil satu permission berdasarkan ID
  async findOne(id: string): Promise<Permissions> {
    const permission = await this.permissionRepository.findOne({ where: { id } });

    if (!permission) {
      throw new NotFoundException(`Permission dengan ID ${id} tidak ditemukan`);
    }

    return permission;
  }

  // Tambah permission baru dengan validasi keunikan nama
  async create(dto: CreatePermissionsDto): Promise<Permissions> {
    await this.ensureNameAvailable(dto.name);

    const newPermission = this.permissionRepository.create(dto);
    return await this.permissionRepository.save(newPermission);
  }

  // Ubah data permission berdasarkan ID
  async update(id: string, dto: CreatePermissionsDto): Promise<Permissions> {
    const permission = await this.findOne(id);

    if (dto.name !== permission.name) {
      await this.ensureNameAvailable(dto.name);
    }

    permission.name = dto.name;
    permission.description = dto.description ?? null;
    return await this.permissionRepository.save(permission);
  }

  // Hapus permission (relasi pada role_permission terhapus otomatis via cascade)
  async remove(id: string): Promise<{ message: string }> {
    const permission = await this.findOne(id);
    await this.permissionRepository.remove(permission);

    return { message: `Permission dengan ID ${id} berhasil dihapus` };
  }

  private async ensureNameAvailable(name: string): Promise<void> {
    const existing = await this.permissionRepository.findOneBy({ name });
    if (existing) {
      throw new ConflictException(`Permission "${name}" sudah ada`);
    }
  }
}