export default function Notice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="status" className="text-sm text-pink-700 bg-pink-50 border border-pink-200 rounded-xl px-3 py-2">
      {message}
    </div>
  );
}
