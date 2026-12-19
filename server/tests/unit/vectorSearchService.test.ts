import { cosineSimilarity, normalizedCosineScore } from '../../src/services/vectorSearchService';

describe('vectorSearchService similarity helpers', () => {
  it('computes cosine similarity for identical, orthogonal, and opposite vectors', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1, 6);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 6);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1, 6);
  });

  it('returns 0 for empty or mismatched-length vectors', () => {
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([1, 2], [1, 2, 3])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 0])).toBe(0);
  });

  it('normalizes cosine similarity to [0, 1] matching Atlas vectorSearchScore', () => {
    expect(normalizedCosineScore([1, 0], [1, 0])).toBeCloseTo(1, 6);
    expect(normalizedCosineScore([1, 0], [0, 1])).toBeCloseTo(0.5, 6);
    expect(normalizedCosineScore([1, 0], [-1, 0])).toBeCloseTo(0, 6);
  });
});
