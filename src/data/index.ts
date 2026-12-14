import type { PosRepository } from './repository';
import { SqlitePosRepository } from './sqlite/sqliteRepository';

let repositoryInstance: PosRepository | null = null;

export function getPosRepository(): PosRepository {
  if (!repositoryInstance) {
    repositoryInstance = new SqlitePosRepository();
  }
  return repositoryInstance;
}
