export {
  makeBrain,
  trait,
  hashId,
  TRAITS,
  SPREAD,
  type Brain,
  type BrainEvent,
  type Trait,
  type TraitHint,
} from './traits';
export { noticed, remembers, MEMORY_KEEP } from './memory';
export {
  lifeStep,
  lifePose,
  lifeDisturbed,
  makeLife,
  placesOf,
  isWitness,
  NEEDS,
  NEED_GO,
  CHAT_RANGE,
  KEEP_AWAY,
  STARE_FROM,
  WARY_FOR,
  type LifeState,
  type Need,
  type Place,
} from './life';
export { driverHint, civilianHint, BACKUP_HINT, K9_HINT } from './hints';
