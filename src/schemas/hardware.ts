import { z } from 'zod';
import { ProvenanceSchema } from './common';

export const SocGenerationSchema = z.enum(['M1', 'M2', 'M3', 'M4', 'M5', 'M6']);
export type SocGeneration = z.infer<typeof SocGenerationSchema>;

export const SocTierSchema = z.enum(['base', 'pro', 'max', 'ultra']);
export type SocTier = z.infer<typeof SocTierSchema>;

export const SocSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  shortName: z.string().min(1),
  generation: SocGenerationSchema,
  tier: SocTierSchema,
  releaseYear: z.number().int().min(2020).max(2030),
  cpuCores: z.object({
    total: z.number().int().positive(),
    super: z.number().int().nonnegative().default(0),
    performance: z.number().int().nonnegative(),
    efficiency: z.number().int().nonnegative(),
  }),
  gpuCores: z.number().int().positive(),
  neuralEngineCores: z.number().int().positive(),
  neuralEngineTops: z.number().positive().nullable(),
  hasGpuNeuralAccelerators: z.boolean(),
  memoryBandwidthGBs: z.number().positive(),
  gpuFp16Tflops: z.number().positive(),
  gpuFp16Confidence: z.enum(['official', 'measured', 'estimated']),
  prefillAcceleratorMultiplier: z.number().min(1).max(4).default(1),
  maxUnifiedMemoryGiB: z.number().int().positive(),
  mediaEngines: z.string().min(1),
  aneUsageNote: z.string().min(1),
  provenance: ProvenanceSchema,
});
export type SocSpec = z.infer<typeof SocSchema>;

export const SocCatalogSchema = z.object({
  schemaVersion: z.string(),
  updatedAt: z.string(),
  socs: z.array(SocSchema).min(1),
});

export const MacFormFactorSchema = z.enum([
  'macbook-air',
  'macbook-pro',
  'mac-mini',
  'mac-studio',
  'imac',
  'mac-pro',
]);
export type MacFormFactor = z.infer<typeof MacFormFactorSchema>;

export const CoolingTypeSchema = z.enum([
  'fanless',
  'single-fan',
  'dual-fan',
  'desktop-active',
  'workstation-active',
]);
export type CoolingType = z.infer<typeof CoolingTypeSchema>;

export const BtoOptionSchema = z.object({
  socId: z.string().min(1),
  allowedMemoryGiB: z.array(z.number().int().positive()).min(1),
  allowedStorageGB: z.array(z.number().int().positive()).min(1),
  baseMemoryGiB: z.number().int().positive(),
  baseStorageGB: z.number().int().positive(),
  basePriceUsd: z.number().nonnegative().nullable(),
  basePriceJpy: z.number().nonnegative().nullable(),
  memoryUpgradeUsd: z.record(z.string(), z.number().nonnegative()),
  memoryUpgradeJpy: z.record(z.string(), z.number().nonnegative()),
  storageUpgradeUsd: z.record(z.string(), z.number().nonnegative()),
  storageUpgradeJpy: z.record(z.string(), z.number().nonnegative()),
  priceConfidence: z.enum(['official', 'estimated', 'unknown']),
  priceRetrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  priceNotes: z.string().optional(),
});
export type BtoOption = z.infer<typeof BtoOptionSchema>;

export const MacFamilySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nameJa: z.string().min(1),
  formFactor: MacFormFactorSchema,
  displaySizeInches: z.number().positive().nullable(),
  releaseDate: z.string().regex(/^\d{4}-\d{2}$/),
  status: z.enum(['current', 'discontinued']),
  cooling: CoolingTypeSchema,
  hasFan: z.boolean(),
  sustainedThermalFactor: z.number().min(0.6).max(1.0),
  portabilityScore: z.number().min(0).max(100),
  weightKg: z.number().positive(),
  chassisMm: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
    depth: z.number().positive(),
  }),
  ssdReadGBsByStorageGB: z.record(z.string(), z.number().positive()),
  btoOptions: z.array(BtoOptionSchema).min(1),
  provenance: ProvenanceSchema,
});
export type MacFamily = z.infer<typeof MacFamilySchema>;

export const MacCatalogSchema = z.object({
  schemaVersion: z.string(),
  updatedAt: z.string(),
  macs: z.array(MacFamilySchema).min(1),
});
