/**
 * useAudio — compatibility re-export.
 * The music layer is now MusicService + useMusic.
 * useAudio is kept so existing imports don't break during the migration.
 * New code should use useMusic directly.
 */
export { useMusic as useAudio } from "./useMusic";
