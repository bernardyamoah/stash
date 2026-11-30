// Devices › Recovery code › New code: the new code, shown once (A1 in stash.pen "Recovery variants · phone").
import { router } from 'expo-router';
import { useState } from 'react';
import { RecoveryCode, takeRecovery } from '../../settings/Recovery';

export default function NewRecovery() {
  const [code] = useState(takeRecovery);
  if (!code) { router.back(); return null; }
  return <RecoveryCode code={code} onDone={() => router.back()} />;
}
