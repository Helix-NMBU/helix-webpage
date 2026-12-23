/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly MEMBER_PERFORMANCE_RELEASE: string;
  readonly VITE_NEON_AUTH_URL?: string;
  readonly VITE_MEMBER_PLATFORM?: string;
}

declare module "*.svg" {
  const content: string;
  export default content;
}

declare module "*.png" {
  const content: string;
  export default content;
}

declare module "*.jpg" {
  const content: string;
  export default content;
}

declare module "*.jpeg" {
  const content: string;
  export default content;
}

declare module "*.gif" {
  const content: string;
  export default content;
}

declare module "*.webp" {
  const content: string;
  export default content;
}
