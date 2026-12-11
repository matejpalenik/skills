import type { Socket } from "node:net";

export const relayPort: number;
export const gatewaySocket: string;
export function assertPeer(socket: Socket, expected: string): Promise<void>;
export function assertDenied(socket: Socket): Promise<void>;
export function assertTaskIsolation(): Promise<void>;
