// Links from a ported page (a TanStack Router file route) to a page that is still in the catch-all
// (src/legacy-routes.tsx). TanStack Router's Link and navigate only accept paths in its route tree,
// so these keep React Router's, with the URL as a string; ReactRouterBridge sends them through
// TanStack Router's history (src/lib/react-router-bridge.tsx).
//
// When a section ports, its PR switches every LegacyLink and useLegacyNavigate call into it to
// TanStack Router's Link and useNavigate (grep for the section's paths here). This module goes in
// Phase 4 step 5, with React Router.
export {Link as LegacyLink, useNavigate as useLegacyNavigate} from 'react-router-dom'
