import { IconLink } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button.tsx';

const MESSAGE_MS = 2000;

export function CopyLink({ artistId }: { artistId: number }) {
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  const copy = () =>
    navigator.clipboard.writeText(`${window.location.origin}/artist/${artistId}`).then(
      () => setMessage('Link copied'),
      () => setMessage('Copy the link from the address bar'),
    );

  return (
    <div className="relative shrink-0">
      <Button
        face="var(--region)"
        ink="var(--color-text-on-region)"
        className="flex size-11 items-center justify-center"
        aria-label="Copy link"
        title="Copy link"
        onClick={() => void copy()}
      >
        <IconLink aria-hidden />
      </Button>
      <p role="status" className="absolute top-full right-0 z-1 whitespace-nowrap">
        {message && (
          <span className="block border border-text bg-bg px-2 py-1 text-small text-text">
            {message}
          </span>
        )}
      </p>
    </div>
  );
}
