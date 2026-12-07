// Supabase Edge Function (runs on Supabase, not in the app): deletes the caller's own account.
// Deploy: npx supabase functions deploy delete-account --project-ref <ref> --use-api
import { withSupabase } from 'npm:@supabase/server@1';

const BUCKET = 'item-files';
const PAGE = 100;

export default {
  // `auth: 'user'` rejects anyone who isn't signed in
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });
    // The account to delete comes from the verified login token, never from the request
    const uid = ctx.userClaims?.id;
    if (!uid) return Response.json({ error: 'Not signed in' }, { status: 401 });

    const storage = ctx.supabaseAdmin.storage.from(BUCKET);

    const filesIn = async (folder: string): Promise<string[]> => {
      const paths: string[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await storage.list(folder, { limit: PAGE, offset });
        if (error) throw error;
        for (const entry of data) {
          const path = `${folder}/${entry.name}`;
          // A folder has no id
          if (entry.id === null) paths.push(...(await filesIn(path)));
          else paths.push(path);
        }
        if (data.length < PAGE) return paths;
      }
    };

    try {
      // Files first: Supabase won't delete a user who still owns any
      const paths = await filesIn(uid);
      for (let i = 0; i < paths.length; i += PAGE) {
        const { error } = await storage.remove(paths.slice(i, i + PAGE));
        if (error) throw error;
      }
      // Every table row belonging to the user goes with it (on delete cascade)
      const { error } = await ctx.supabaseAdmin.auth.admin.deleteUser(uid);
      if (error) throw error;
      return Response.json({ deleted: true });
    } catch (err) {
      console.error('Failed to delete account:', err);
      return Response.json({ error: 'The account could not be deleted' }, { status: 500 });
    }
  }),
};
