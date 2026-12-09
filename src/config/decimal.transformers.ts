import { ValueTransformer } from 'typeorm';

// Konversi tipe DECIMAL dari PostgreSQL (string) ke number saat dibaca TypeORM
export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) =>
    value === null || value === undefined ? value : parseFloat(value),
};