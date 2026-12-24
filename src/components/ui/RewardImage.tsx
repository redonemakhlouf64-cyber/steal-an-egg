import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

interface RewardImageProps {
  src: string;
  srcSet?: string;
  sizes?: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
}

type ImageStatus = 'loading' | 'loaded' | 'error';

/**
 * Image with a lightweight loading skeleton, fade-in and a friendly fallback
 * when artwork cannot be loaded. Sizes are reserved in CSS to avoid layout shift.
 */
export function RewardImage({
  src,
  srcSet,
  sizes,
  alt,
  width,
  height,
  className,
  loading = 'lazy',
  fetchPriority,
}: RewardImageProps) {
  const [status, setStatus] = useState<ImageStatus>('loading');
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) setStatus('loaded');
  }, [src]);

  if (status === 'error') {
    return (
      <div className={`reward-image reward-image--fallback ${className ?? ''}`} role="img" aria-label={`${alt} artwork unavailable`}>
        <Icon name="image" size={26} />
        <span>Artwork unavailable</span>
      </div>
    );
  }

  return (
    <>
      {status === 'loading' && <span className="reward-image__skeleton" aria-hidden="true" />}
      <img
        ref={imageRef}
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        className={`reward-image ${status === 'loaded' ? 'is-loaded' : ''} ${className ?? ''}`}
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('error')}
      />
    </>
  );
}
