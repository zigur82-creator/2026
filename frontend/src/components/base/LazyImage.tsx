/**
 * Lazy Loading 이미지 컴포넌트
 * Intersection Observer API를 사용하여 이미지가 뷰포트에 들어올 때 로드
 */
import { useState, useEffect, useRef } from 'react';
import type { ImgHTMLAttributes } from 'react';
import Skeleton from './Skeleton';

export interface LazyImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string;
  alt: string;
  fallback?: string;
  skeletonWidth?: number | string;
  skeletonHeight?: number | string;
}

export default function LazyImage({
  src,
  alt,
  fallback,
  skeletonWidth = '100%',
  skeletonHeight = '100%',
  style,
  className = '',
  ...props
}: LazyImageProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setImageSrc(src);
            observer.disconnect();
          }
        });
      },
      {
        rootMargin: '50px', // 뷰포트 50px 전에 미리 로드
      }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [src]);

  const handleLoad = () => {
    setIsLoaded(true);
  };

  const handleError = () => {
    if (fallback) {
      setImageSrc(fallback);
      setIsLoaded(true);
    }
  };

  if (!imageSrc) {
    return (
      <div
        ref={containerRef}
        style={{
          width: skeletonWidth,
          height: skeletonHeight,
          display: 'inline-block',
          ...style,
        }}
        className={className}
      >
        <Skeleton width={skeletonWidth} height={skeletonHeight} />
      </div>
    );
  }

  return (
    <img
      src={imageSrc}
      alt={alt}
      style={{
        opacity: isLoaded ? 1 : 0,
        transition: 'opacity 0.3s ease-in-out',
        width: skeletonWidth,
        height: skeletonHeight,
        ...style,
      }}
      className={className}
      onLoad={handleLoad}
      onError={handleError}
      loading="lazy"
      {...props}
    />
  );
}

