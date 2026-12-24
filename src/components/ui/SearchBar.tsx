import type { RefObject } from 'react';
import { SITE } from '../../data/site';
import { Icon } from './Icon';

interface SearchBarProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
}

/** Live catalog search input with a clear button. */
export function SearchBar({ id, value, onChange, onClear, inputRef }: SearchBarProps) {
  return (
    <div className="search-bar" role="search">
      <label className="sr-only" htmlFor={id}>
        Search rewards
      </label>
      <Icon name="search" size={19} className="search-bar__icon" />
      <input
        ref={inputRef}
        id={id}
        className="search-bar__input"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            onClear();
          }
        }}
        placeholder={SITE.searchPlaceholder}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={80}
        enterKeyHint="search"
        aria-controls="catalog-results"
      />
      {value && (
        <button type="button" className="search-bar__clear" onClick={onClear} aria-label="Clear search">
          <Icon name="close" size={17} />
        </button>
      )}
    </div>
  );
}
