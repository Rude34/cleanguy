import { validRange, type Range } from '@/lib/warehouse/merge-mode';

export default function QuantityRange({
  value,
  change,
}: {
  value: Range;
  change: (next: Range) => void;
}) {
  return (
    <>
      {(['min', 'max'] as const).map((key) => (
        <label key={key}>
          Kaynak adet · {key === 'min' ? 'en az' : 'en çok'}
          <input
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            placeholder={key === 'min' ? 'Alt sınır yok' : 'Örn. 100'}
            value={value[key]}
            onChange={(e) => change({ ...value, [key]: e.target.value })}
          />
        </label>
      ))}
      {!validRange(value) && (
        <p role="alert">
          Negatif olmayan tam sayı girin. Alt sınır üst sınırı geçemez.
        </p>
      )}
    </>
  );
}
