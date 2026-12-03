import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BooleanInput, RatingInput, TextInput } from '../src/components/inputs';

function StatefulBoolean({ initial = null as boolean | null, spy = (_: boolean | null) => {} }) {
  const [value, setValue] = useState<boolean | null>(initial);
  return (
    <>
      <span id="lbl">Was sick</span>
      <BooleanInput
        labelledBy="lbl"
        value={value}
        onChange={(v) => {
          spy(v);
          setValue(v);
        }}
      />
    </>
  );
}

describe('BooleanInput', () => {
  it('moves between not recorded, yes and no', async () => {
    const spy = vi.fn();
    render(<StatefulBoolean spy={spy} />);
    expect(screen.getByText('Not recorded')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(spy).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('button', { name: 'Yes' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Not recorded')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(spy).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(spy).toHaveBeenLastCalledWith(null);
    expect(screen.getByText('Not recorded')).toBeInTheDocument();
  });

  it('is labelled by the category title', () => {
    render(<StatefulBoolean />);
    expect(screen.getByRole('group', { name: 'Was sick' })).toBeInTheDocument();
  });
});

describe('RatingInput', () => {
  it('shows one button per step and reports clicks', async () => {
    const onChange = vi.fn();
    render(<RatingInput labelledBy="x" value={null} min={1} max={10} onChange={onChange} />);
    expect(screen.getAllByRole('radio')).toHaveLength(10);
    await userEvent.click(screen.getByRole('radio', { name: '6' }));
    expect(onChange).toHaveBeenCalledWith(6);
  });

  it('clears when the selected value is pressed again', async () => {
    const onChange = vi.fn();
    render(<RatingInput labelledBy="x" value={6} min={1} max={10} onChange={onChange} />);
    expect(screen.getByRole('radio', { name: '6' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: '6' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('supports arrow keys', async () => {
    const onChange = vi.fn();
    render(<RatingInput labelledBy="x" value={5} min={1} max={10} onChange={onChange} />);
    screen.getByRole('radio', { name: '5' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith(6);
    await userEvent.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith(4);
  });

  it('warns about a value outside the range', () => {
    render(<RatingInput labelledBy="x" value={9} min={1} max={5} onChange={() => {}} />);
    expect(screen.getByText(/outside the current range/)).toBeInTheDocument();
  });

  it('uses a slider for large ranges', () => {
    render(<RatingInput labelledBy="x" value={50} min={0} max={100} onChange={() => {}} />);
    expect(screen.getByRole('slider')).toHaveValue('50');
  });
});

describe('TextInput', () => {
  it('shows the example text as placeholder', () => {
    render(<TextInput labelledBy="x" value="" placeholder="e.g. walk" onChange={() => {}} onBlur={() => {}} />);
    expect(screen.getByPlaceholderText('e.g. walk')).toBeInTheDocument();
  });
});
