export type PresenceLoadPolicy = 'always' | 'on_demand';

export type PresenceSource = Readonly<{
  kind: string;
  reference?: string;
  lastEditedAt?: string;
  sha256: string;
}>;

export type PresenceManifest = Readonly<{
  bundleId: string;
  version: string;
  effectiveAt: string;
  requiredKeys: readonly string[];
  source: PresenceSource;
  manifestSha256: string;
}>;

export type PresenceSection = Readonly<{
  bundleId: string;
  key: string;
  revision: number;
  content: string;
  contentSha256: string;
  loadPolicy: PresenceLoadPolicy;
  ordinal: number;
}>;

export type PresenceBundle = Readonly<{
  manifest: PresenceManifest;
  sections: readonly PresenceSection[];
}>;

export type CompiledPresenceBundle = Readonly<{
  text: string;
  metadata: Readonly<{
    bundleId: string;
    version: string;
    effectiveAt: string;
    sourceSha256: string;
    manifestSha256: string;
    loadedKeys: readonly string[];
    availableKeys: readonly string[];
  }>;
}>;

