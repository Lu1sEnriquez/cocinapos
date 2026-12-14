import type { PosRepository } from './repository';
import { WebFallbackPosRepository } from './sqlite/webFallbackRepository';

let repositoryInstance: PosRepository | null = null;

export function getPosRepository(): PosRepository {
  if (!repositoryInstance) {
    repositoryInstance = new WebFallbackPosRepository();
  }
  return repositoryInstance;
}
