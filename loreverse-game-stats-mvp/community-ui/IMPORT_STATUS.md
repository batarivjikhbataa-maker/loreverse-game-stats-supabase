# Community UI import status

The original CordMN React/Vite source has been imported into this isolated directory without changing its UI components or styles.

## Current behavior
- This is a frontend prototype, not yet connected to LOREVERSE production services.
- Chat, server, channel, profile, and friend state are stored in browser localStorage.
- Cross-tab message updates use BroadcastChannel.
- Automated replies and voice-stage activity are simulated.
- No Supabase client, LOREVERSE API calls, WebRTC media capture, or production persistence is configured in this source package.

## Integration boundary
Do not deploy this folder as the live Community replacement until the UI is mounted into the existing LOREVERSE route, identity is bound to the existing Supabase Auth session, and each data operation is mapped to the verified production Community schema and RLS policies. Do not apply the prototype's seed data or any unrelated migration to production.
