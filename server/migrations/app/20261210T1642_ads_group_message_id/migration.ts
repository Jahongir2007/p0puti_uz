#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/0f5896e5c306393d8f5aadc75d11d67ff55b15074972f163881df2ec8da11dcd/contract';
import startContract from '../../snapshots/0f5896e5c306393d8f5aadc75d11d67ff55b15074972f163881df2ec8da11dcd/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/fd90de7d9c4530efd4aadc47ca6eaa0e32ae2b53aefe1b6d2810239d63d880a5/contract';
import endContract from '../../snapshots/fd90de7d9c4530efd4aadc47ca6eaa0e32ae2b53aefe1b6d2810239d63d880a5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'ads',
        column: col('group_message_id', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
