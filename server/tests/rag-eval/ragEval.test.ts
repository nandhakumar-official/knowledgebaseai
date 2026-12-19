import evalCases from './ragEvalSet.json';
import { askKnowledgeBase } from '../../src/services/ragService';
import * as vectorSearchService from '../../src/services/vectorSearchService';
import * as geminiService from '../../src/services/geminiService';

jest.mock('../../src/services/vectorSearchService');
jest.mock('../../src/services/geminiService');

const mockedSearch = jest.mocked(vectorSearchService.searchUserChunks);
const mockedGemini = jest.mocked(geminiService.generateGeminiText);

describe('RAG Quality Evaluation Set', () => {
  it.each(evalCases)('$id: $question', async (testCase) => {
    mockedSearch.mockResolvedValue({
      mode: 'atlas_vector',
      results: testCase.mockChunks as vectorSearchService.VectorSearchResult[],
    });

    if (testCase.mockGeminiJson) {
      mockedGemini.mockResolvedValue(JSON.stringify(testCase.mockGeminiJson));
    }

    const res = await askKnowledgeBase('eval-user', testCase.question);

    expect(res.grounded).toBe(testCase.expectedGrounded);
    expect(res.answer.toLowerCase()).toContain(testCase.expectedAnswerSubstring.toLowerCase());

    if (testCase.expectedGrounded) {
      expect(res.citations.length).toBeGreaterThan(0);
      expect(res.citations[0]?.sourceTitle).toBe(testCase.expectedSourceTitle);
      expect(res.citations[0]?.pageNumber).toBe(testCase.expectedPageNumber);
    } else {
      expect(res.citations).toEqual([]);
    }
  });
});
