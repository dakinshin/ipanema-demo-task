'use client';

import type { ClipboardEvent, KeyboardEvent } from 'react';
import { TextInput, type TextInputProps } from '@mantine/core';
import { PatternFormat, type PatternFormatProps } from 'react-number-format';

type Props = Omit<TextInputProps, 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
};

const PHONE_FORMAT = '+7 (###) ###-##-##';

function nationalDigits(value: string) {
  const digits = value.replace(/\D/g, '');

  if (value.trim().startsWith('+7')) return digits.slice(1, 11);
  if (digits.startsWith('8')) return digits.slice(1, 11);
  if (digits.startsWith('7') && digits.length > 10) return digits.slice(1, 11);

  return digits.slice(0, 10);
}

function maskedPhone(value: string) {
  const digits = nationalDigits(value);
  if (!digits) return '';

  let result = `+7 (${digits.slice(0, 3)}`;
  if (digits.length >= 3) result += ')';
  if (digits.length > 3) result += ` ${digits.slice(3, 6)}`;
  if (digits.length > 6) result += `-${digits.slice(6, 8)}`;
  if (digits.length > 8) result += `-${digits.slice(8, 10)}`;

  return result;
}

export function PhoneInput({ value, onValueChange, ...props }: Props) {
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    props.onKeyDown?.(event);
    if (event.defaultPrevented) return;

    if (event.key === '7' && nationalDigits(value).length === 0) {
      event.preventDefault();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    props.onPaste?.(event);
    if (event.defaultPrevented) return;

    const pasted = event.clipboardData.getData('text');
    if (pasted.replace(/\D/g, '').length < 10) return;

    event.preventDefault();
    onValueChange(maskedPhone(pasted));
  };

  const inputProps = {
    ...props,
    customInput: TextInput,
    value: nationalDigits(value),
    onValueChange: (values: { formattedValue: string }) => onValueChange(values.formattedValue),
    onKeyDown: handleKeyDown,
    onPaste: handlePaste,
    format: PHONE_FORMAT,
    mask: '_',
    allowEmptyFormatting: true,
    inputMode: 'tel',
  } as PatternFormatProps;

  return <PatternFormat {...inputProps} />;
}
