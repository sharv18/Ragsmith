from app.rag import retrieval

VECTORS = [[1.0, 0.0], [0.9, 0.1], [0.0, 1.0]]
TEXTS = ["general campus notes", "parking for bicycles", "library fine per book"]


def test_hybrid_lets_an_exact_word_match_win():
    by_meaning = retrieval.search([1.0, 0.0], VECTORS, 2, "similarity")
    assert [i for i, _ in by_meaning] == [0, 1]
    hybrid = retrieval.search([1.0, 0.0], VECTORS, 2, "hybrid", "library fine", TEXTS)
    assert 2 in [i for i, _ in hybrid]
    assert dict(hybrid)[2] == 0.0  # the score shown stays the similarity


def test_hybrid_without_any_matching_word_follows_meaning():
    hits = retrieval.search([1.0, 0.0], VECTORS, 3, "hybrid", "zebra", TEXTS)
    assert [i for i, _ in hits] == [0, 1, 2]
