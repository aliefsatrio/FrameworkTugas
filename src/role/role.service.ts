import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Permissions } from '../permissions/entities/permissions.entity.js';
import { RolePermission } from '../permissions/entities/role_permissions.entity.js';
import { AssignPermissionDto } from '../permissions/dto/assign-permission.dto.js';
import { Users } from '../users/entities/user.entity.js';
import { UserRole } from '../users/entities/user_role.entity.js';
import { AssignRoleDto } from '../users/dto/assign-role.dto.js';
import { Role } from './entities/role.entity.js';
import { CreateRoleDto } from './dto/create_role.dto.js';

@Injectable()
export class RoleService {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(Permissions)
    private readonly permissionRepository: Repository<Permissions>,
    @InjectRepository(RolePermission)
    private readonly rolePermissionRepository: Repository<RolePermission>,
    @InjectRepository(Users)
    private readonly userRepository: Repository<Users>,
    @InjectRepository(UserRole)
    private readonly userRoleRepository: Repository<UserRole>,
  ) {}

  // Relasi yang disertakan agar daftar permission pada role ikut termuat
  private readonly withPermissions = { rolePermissions: { permission: true } };

  // Format output menjadi role beserta array permissions tanpa objek pivot
  private toResponse(role: Role) {
    const { rolePermissions, ...rest } = role;

    return {
      ...rest,
      permissions: (rolePermissions ?? []).map((item) => item.permission),
    };
  }

  // Ambil seluruh role berikut permission masing-masing
  async findAll() {
    const roles = await this.roleRepository.find({
      relations: this.withPermissions,
      order: { name: 'ASC' },
    });

    return roles.map((role) => this.toResponse(role));
  }

  // Ambil detail satu role berdasarkan ID
  async findOne(id: string) {
    return this.toResponse(await this.findEntity(id));
  }

  // Buat role baru
  async create(dto: CreateRoleDto) {
    await this.ensureNameAvailable(dto.name);

    const newRole = this.roleRepository.create(dto);
    const saved = await this.roleRepository.save(newRole);

    return this.findOne(saved.id);
  }

  // Ubah data role berdasarkan ID
  async update(id: string, dto: CreateRoleDto) {
    const role = await this.findEntity(id);

    if (dto.name !== role.name) {
      await this.ensureNameAvailable(dto.name);
    }

    role.name = dto.name;
    role.description = dto.description ?? null;
    await this.roleRepository.save(role);

    return this.findOne(id);
  }

  // Hapus role (data di role_permission dan user_role ikut terhapus)
  async remove(id: string): Promise<{ message: string }> {
    const role = await this.findEntity(id);
    await this.roleRepository.remove(role);

    return { message: `Role dengan ID ${id} berhasil dihapus` };
  }

  // Tambahkan permission ke sebuah role
  async assignPermission(roleId: string, dto: AssignPermissionDto) {
    const role = await this.findEntity(roleId);

    const permission = await this.permissionRepository.findOneBy({
      id: dto.permission,
    });
    if (!permission) {
      throw new NotFoundException(
        `Permission dengan ID ${dto.permission} tidak ditemukan`,
      );
    }

    const existing = await this.rolePermissionRepository.findOneBy({
      roleId,
      permissionId: permission.id,
    });
    if (existing) {
      throw new ConflictException(
        `Permission "${permission.name}" sudah dimiliki role "${role.name}"`,
      );
    }

    await this.rolePermissionRepository.save(
      this.rolePermissionRepository.create({
        roleId,
        permissionId: permission.id,
      }),
    );

    return {
      message: `Permission "${permission.name}" berhasil ditetapkan ke role "${role.name}"`,
      data: await this.findOne(roleId),
    };
  }

  // Tambahkan role ke seorang user
  async assignRoleToUser(userId: string, dto: AssignRoleDto) {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user) {
      throw new NotFoundException(`User dengan ID ${userId} tidak ditemukan`);
    }

    const role = await this.roleRepository.findOneBy({ id: dto.role });
    if (!role) {
      throw new NotFoundException(`Role dengan ID ${dto.role} tidak ditemukan`);
    }

    const existing = await this.userRoleRepository.findOneBy({
      userId,
      roleId: role.id,
    });
    if (existing) {
      throw new ConflictException(`User sudah memiliki role "${role.name}"`);
    }

    await this.userRoleRepository.save(
      this.userRoleRepository.create({ userId, roleId: role.id }),
    );

    const userRoles = await this.userRoleRepository.find({
      where: { userId },
      relations: { role: this.withPermissions },
    });

    // Field password dikecualikan dari respons
    return {
      message: `Role "${role.name}" berhasil ditetapkan ke user "${user.nama}"`,
      data: {
        id: user.id,
        nama: user.nama,
        email: user.email,
        roles: userRoles.map((item) => this.toResponse(item.role)),
      },
    };
  }

  private async findEntity(id: string): Promise<Role> {
    const role = await this.roleRepository.findOne({
      where: { id },
      relations: this.withPermissions,
    });

    if (!role) {
      throw new NotFoundException(`Role dengan ID ${id} tidak ditemukan`);
    }

    return role;
  }

  private async ensureNameAvailable(name: string): Promise<void> {
    const existing = await this.roleRepository.findOneBy({ name });
    if (existing) {
      throw new ConflictException(`Role "${name}" sudah ada`);
    }
  }
}