'use client';

import { useState, type InputHTMLAttributes } from 'react';
import { IconEye, IconEyeOff } from './icons';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

/** A password box with an eye button that shows or hides what was typed. */
export function PasswordInput({ className = 'input', ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const label = visible ? 'Hide password' : 'Show password';
  return (
    <div className="password-field">
      <input {...props} className={className} type={visible ? 'text' : 'password'} spellCheck={false} autoCapitalize="off" />
      <button type="button" className="password-toggle" aria-label={label} aria-pressed={visible} aria-controls={props.id} title={label} onClick={() => setVisible((v) => !v)}>
        {visible ? <IconEyeOff /> : <IconEye />}
      </button>
    </div>
  );
}
