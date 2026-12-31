import type { Profile } from '@grani/shared';

export type UserProfile = Pick<
  Profile,
  'id' | 'role' | 'full_name' | 'phone' | 'is_active' | 'avatar_url'
>;

export function hasValidPhone(profile: UserProfile | null): boolean {
  return typeof profile?.phone === 'string' && profile.phone.trim().length > 0;
}
