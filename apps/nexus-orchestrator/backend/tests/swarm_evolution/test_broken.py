from tests.swarm_evolution.broken import multiply_by_two

def test_multiply():
    assert multiply_by_two(2) == 4
    assert multiply_by_two(5) == 10
    assert multiply_by_two(0) == 0
