import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RatingInput, scaleLabels, TextInput } from '../src/components/inputs';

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

  it('uses a slider for a small range when chosen', async () => {
    const onChange = vi.fn();
    render(<RatingInput labelledBy="x" value={null} min={1} max={10} display="slider" onChange={onChange} />);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('aria-valuetext', 'Not recorded');
    fireEvent.change(slider, { target: { value: '7' } });
    expect(onChange).toHaveBeenCalledWith(7);
  });

  it('shows the numbers of the scale and a clear "Not set" state', () => {
    render(<RatingInput labelledBy="x" value={null} min={1} max={10} display="slider" onChange={() => {}} />);
    expect(document.querySelectorAll('.rating-scale span')).toHaveLength(10);
    expect(screen.getByText('Not set')).toBeInTheDocument();
    expect(screen.queryByText('–')).toBeNull();
  });

  it('records the shown value when an unset slider is tapped', async () => {
    const onChange = vi.fn();
    render(<RatingInput labelledBy="x" value={null} min={1} max={10} display="slider" onChange={onChange} />);
    await userEvent.click(screen.getByRole('slider'));
    expect(onChange).toHaveBeenCalledWith(6);
  });

  it('offers to clear a value set with the slider', async () => {
    const onChange = vi.fn();
    render(<RatingInput labelledBy="x" value={7} min={1} max={10} display="slider" onChange={onChange} />);
    expect(document.querySelector('output.rating-readout')).toHaveTextContent('7');
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});

describe('scaleLabels', () => {
  it('lists every value for small ranges and round steps for large ones', () => {
    expect(scaleLabels(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(scaleLabels(0, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(scaleLabels(0, 100)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(scaleLabels(1, 100)).toEqual([1, 20, 40, 60, 80, 100]);
    expect(scaleLabels(-10, 10)).toEqual([-10, -5, 0, 5, 10]);
  });
});

describe('TextInput', () => {
  it('shows the example text as placeholder', () => {
    render(<TextInput labelledBy="x" value="" placeholder="e.g. walk" onChange={() => {}} onBlur={() => {}} />);
    expect(screen.getByPlaceholderText('e.g. walk')).toBeInTheDocument();
  });
});
