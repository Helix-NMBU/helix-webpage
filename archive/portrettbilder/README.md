# Member portraits

The public Members page currently uses `public/portrettbilder/the_stig_male.webp` for every member. Vite copies everything in `public/` into each deployment, so the unused originals live here.

To restore individual portraits, move the photos the page will use back to `public/portrettbilder/`, update [Team.tsx](../../src/features/Team/Team.tsx) and keep the shared image as a fallback. Run `npm run build` to check the deployment size.
