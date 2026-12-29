import type { User } from '@sonomad/shared';
import { IconUser } from '@tabler/icons-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';

const style = { '--face': 'var(--color-bg)', '--ink': 'var(--color-text)' } as CSSProperties;
const look = 'swap-button flex min-h-11 items-center gap-2 px-3 py-2 font-semibold';

/** The way to the profile, or to the sign-in form for guests. Administrators also see "Admin". */
export function TopLinks({ user }: { user: User | null }) {
  return (
    <nav aria-label="Account" className="absolute top-3 right-5 flex">
      {user?.role === 'admin' && (
        <Link to="/admin" className={look} style={style}>
          Admin
        </Link>
      )}
      <Link to={user ? '/profile' : '/sign-in'} className={look} style={style}>
        {user && <IconUser size={20} aria-hidden />}
        {user ? 'Profile' : 'Sign in'}
      </Link>
    </nav>
  );
}
