import { describe, vi } from 'vitest';
import { everyPart } from './everyPartShot';

vi.mock('../src/render/impacts', () => ({
  createImpacts: () => ({ count: () => 0, reset: () => {}, update: () => {} }),
}));

describe('everything that shows on a woman can be shot', () => everyPart('woman'));
