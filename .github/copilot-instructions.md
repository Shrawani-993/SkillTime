# Copilot Instructions

- Keep changes focused and preserve existing APIs and behavior unless a request
  explicitly calls for a change.
- Prefer clear, standard-library Python and follow the patterns used by nearby
  modules.
- When a request calls for an implementation from scratch, use the requested
  data structure rather than substituting a built-in container.
- Add docstrings to public classes and methods. For data-structure operations,
  include concise time-complexity comments where relevant.
- For new standalone modules, include a small `if __name__ == "__main__"`
  test block covering the requested behavior.
- Run the focused tests or test block and check diagnostics for changed Python
  files.
