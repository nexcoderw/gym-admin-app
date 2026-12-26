import { config } from 'zod/v4/core';

// Configure validation before client schemas initialize so Zod never probes dynamic code execution.
config({ jitless: true });
