import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Category } from '@shared/types';
import { api } from '../src/api/client';
import { CategoryField } from '../src/components/CategoryField';
import { TEXT_SAVE_DELAY_MS } from '../src/components/useFieldSaver';

const base: Category = {
  id: 1,
  name: 'Goals for tomorrow',
  icon: 'mdi-flag',
  kind: 'text',
  minValue: null,
  maxValue: null,
  placeholder: 'e.g. walk',
  reflectsCategoryId: null,
  groupId: null,
  ratingStyle: 'buttons',
  fullWidth: false,
  required: false,
  options: [],
  sortOrder: 0,
  archived: false,
  createdAt: '',
  updatedAt: '',
};
const goals = base;
const reflection: Category = { ...base, id: 2, name: 'Reflection', reflectsCategoryId: 1, placeholder: null };
const rating: Category = { ...base, id: 3, name: 'Day score', kind: 'rating', minValue: 1, maxValue: 10 };

let setValue: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  setValue = vi
    .spyOn(api, 'setValue')
    .mockImplementation(async (date, categoryId, value) => ({ date, categoryId, value }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('CategoryField', () => {
  it('follows the category’s input style and width', () => {
    const { container, rerender } = render(<CategoryField category={rating} all={[rating]} date="2026-03-01" initial={4} />);
    expect(screen.getAllByRole('radio')).toHaveLength(10);
    expect(container.querySelector('.field')).not.toHaveClass('wide');
    rerender(
      <CategoryField
        category={{ ...rating, ratingStyle: 'slider', fullWidth: true }}
        all={[rating]}
        date="2026-03-01"
        initial={4}
      />,
    );
    expect(screen.getByRole('slider')).toHaveValue('4');
    expect(container.querySelector('.field')).toHaveClass('wide');
  });

  it('titles a reflecting field and shows the previous day’s text', () => {
    render(
      <CategoryField
        category={reflection}
        all={[goals, reflection]}
        date="2026-03-02"
        initial={null}
        reflection={{ date: '2026-03-01', value: 'Call mum' }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Reflection Goals for tomorrow' })).toBeInTheDocument();
    expect(screen.getByText('Call mum')).toBeInTheDocument();
  });

  it('says when nothing was recorded the day before', () => {
    render(
      <CategoryField
        category={reflection}
        all={[goals, reflection]}
        date="2026-03-02"
        initial={null}
        reflection={{ date: '2026-03-01', value: null }}
      />,
    );
    expect(screen.getByText(/Nothing recorded for/)).toBeInTheDocument();
  });

  it('saves ratings immediately', async () => {
    render(<CategoryField category={rating} all={[rating]} date="2026-03-02" initial={null} />);
    await userEvent.click(screen.getByRole('radio', { name: '8' }));
    expect(setValue).toHaveBeenCalledWith('2026-03-02', 3, 8);
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('rolls a rating back and offers a retry when saving fails', async () => {
    setValue.mockRejectedValueOnce(new Error('Cannot reach the server'));
    render(<CategoryField category={rating} all={[rating]} date="2026-03-02" initial={4} />);
    await userEvent.click(screen.getByRole('radio', { name: '8' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
    expect(screen.getByRole('radio', { name: '4' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(setValue).toHaveBeenLastCalledWith('2026-03-02', 3, 4);
  });

  it('debounces text and saves once after a pause', async () => {
    vi.useFakeTimers();
    render(<CategoryField category={goals} all={[goals]} date="2026-03-02" initial={null} />);
    const box = screen.getByRole('textbox');
    fireEvent.change(box, { target: { value: 'W' } });
    fireEvent.change(box, { target: { value: 'Walk' } });
    expect(setValue).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(TEXT_SAVE_DELAY_MS);
    });
    expect(setValue).toHaveBeenCalledTimes(1);
    expect(setValue).toHaveBeenCalledWith('2026-03-02', 1, 'Walk');
  });

  it('saves text right away on blur', () => {
    render(<CategoryField category={goals} all={[goals]} date="2026-03-02" initial={null} />);
    const box = screen.getByRole('textbox');
    fireEvent.change(box, { target: { value: 'Read' } });
    fireEvent.blur(box);
    expect(setValue).toHaveBeenCalledWith('2026-03-02', 1, 'Read');
  });

  it('saves pending text when unmounted', () => {
    const { unmount } = render(<CategoryField category={goals} all={[goals]} date="2026-03-02" initial={null} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Unsaved' } });
    unmount();
    expect(setValue).toHaveBeenCalledWith('2026-03-02', 1, 'Unsaved');
  });
});
