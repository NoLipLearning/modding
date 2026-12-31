import { viewPass } from './viewPass';

/** The rest of fire and smoke, worked out in C# in the Unity version (Assets/Scripts/FireHost.cs, --old-fireFX). Never in a browser. */
type Host = { Foam(about: Float64Array, numbers: number, into: Float32Array): number };
export const fireHost = (globalThis as unknown as { hosts?: { fireFX?: Host } }).hosts?.fireFX;
export const firePass = viewPass('fireFX', 1024);
