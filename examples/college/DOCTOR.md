# Testing the doctor

Each fault was planted on purpose, with the correct cause fixed in advance.

- development: 0 of 4 diagnosed; right cause first in 0, listed in 0
- hidden: 0 of 5 diagnosed; right cause first in 0, listed in 0

| Set | Planted fault | Correct cause | Question | Diagnosed causes |
|---|---|---|---|---|
| development | only 1 chunk retrieved | top_k_too_small | What do I need to pass a course? | not run yet |
| development | only 1 chunk retrieved | top_k_too_small | How much is a replacement identity card? | not run yet |
| development | document missing | missing_relevant_chunk | How many books can I take home, and for how long? | not run yet |
| development | document missing | missing_relevant_chunk | Can I borrow a thesis? | not run yet |
| hidden | only 1 chunk retrieved | top_k_too_small | What does it cost to apply, and can I get it back? | not run yet |
| hidden | only 1 chunk retrieved | top_k_too_small | What happens if I come back late to the hostel three times in a month? | not run yet |
| hidden | tiny chunks | poor_chunk_boundaries | What does it cost to apply, and can I get it back? | not run yet |
| hidden | document missing | missing_relevant_chunk | Is the library open on Sunday? | not run yet |
| hidden | document missing | missing_relevant_chunk | What is the fine for returning a library book late? | not run yet |
