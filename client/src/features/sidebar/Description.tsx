interface DescriptionProps {
  description: { text: string; source: string; url: string | null };
}

/** A text with the attribution that the licence of Wikipedia asks for. */
export function Description({ description: { text, source, url } }: DescriptionProps) {
  return (
    <p className="mt-3">
      {text}
      {source === 'wikipedia' && url && (
        <>
          {' '}
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="text-legal whitespace-nowrap underline hover:no-underline"
          >
            Wikipedia, CC BY-SA 4.0
          </a>
        </>
      )}
    </p>
  );
}
