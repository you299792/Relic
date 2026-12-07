/** Deleting the signed-in account. */
import { supabase } from '../utils/supabase';
import { forgetAccount, initSync, pauseSync, pullForKeeping } from './sync';

/** Some of the account's files couldn't be downloaded, so keeping the items would lose them. */
export class MissingFilesError extends Error {
  constructor(readonly count: number) {
    super(`${count} ${count === 1 ? 'file' : 'files'} couldn’t be downloaded.`);
  }
}

async function requestDeletion() {
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (!error) return;
  console.error('Failed to delete the account:', error);
  // The reply can be lost after the account was already deleted
  const { error: userError } = await supabase.auth.getUser();
  if (userError?.code === 'user_not_found') return;
  throw new Error('Your account couldn’t be deleted. Check your connection and try again.');
}

/**
 * Deletes the account and its cloud data for good. With `keep`, this device's items stay (after
 * downloading what it is missing); otherwise they are erased. Nothing on the device is removed
 * unless the account was actually deleted.
 */
export async function deleteAccount(uid: string, { keep = false, allowMissing = false }) {
  // So nothing is uploaded while the account is being removed
  pauseSync();
  try {
    if (keep) {
      const missing = await pullForKeeping(uid);
      if (missing > 0 && !allowMissing) throw new MissingFilesError(missing);
    }
    await requestDeletion();
  } catch (err) {
    void initSync(uid);
    throw err;
  }
  try {
    await forgetAccount(uid, keep);
  } catch (err) {
    console.error('Failed to tidy up after deleting the account:', err);
  }
  // Only this device's session: the account it belonged to no longer exists
  await supabase.auth.signOut({ scope: 'local' });
}
