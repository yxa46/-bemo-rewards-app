import type { FirebaseOptions } from 'firebase/app';

type FirebaseWebConfig = FirebaseOptions & { firestoreDatabaseId: string };

function readFirebaseConfig(raw: string | undefined): FirebaseWebConfig | undefined {
  if (!raw) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim());
  } catch {
    return undefined;
  }

  if (!parsed || typeof parsed !== 'object') return undefined;

  const config = parsed as Partial<FirebaseWebConfig>;
  const required = [config.apiKey, config.appId, config.authDomain, config.projectId, config.firestoreDatabaseId];
  if (required.some((value) => typeof value !== 'string' || !value.trim())) return undefined;

  return config as FirebaseWebConfig;
}

export const firebaseConfig = readFirebaseConfig(import.meta.env.VITE_FIREBASE_CONFIG);
