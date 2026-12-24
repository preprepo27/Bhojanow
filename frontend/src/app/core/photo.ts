/** The address of an uploaded photo, or a quiet placeholder. */
export function photo(id: string | null): string {
  return id ? '/api/restaurants/photos/' + id : 'no-photo.svg';
}
