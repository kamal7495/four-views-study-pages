{id:'tags',short:'Tags',title:`Tags, releases and worktrees`,
 body:[
  `A tag is a fixed name for one commit, used to mark releases. A lightweight tag is a bare pointer. An annotated tag, made with [[git tag -a]], is an object with an author, a date and a message, and can be signed. Tags are not pushed by default: push one with [[git push origin v1.2.0]], or use [[--follow-tags]].`,
  `[[git worktree add]] checks out another branch in a second folder that shares the same repository, so you can fix a bug on main without stashing your feature work. [[git describe]] names any commit relative to the nearest tag, for example [[v1.2.0-3-g9c0d1e2]].`],
 analogy:`A tag is a constant and a branch is a variable. A worktree is a second working directory backed by the same object store.`,
 codes:[{file:'Terminal',lang:'sh',code:`git tag -a v1.2.0 -m "Release 1.2.0"     # annotated tag on HEAD
git push origin v1.2.0                   # tags are not pushed by default
git tag --list "v1.*"
git describe                             # e.g. v1.2.0-3-g9c0d1e2: 3 commits after v1.2.0

git worktree add ../hotfix main          # second checkout; main must not be checked out elsewhere
cd ../hotfix                             # fix, commit and push from here
git worktree remove ../hotfix`}],
 say:`Releases get annotated tags that I push explicitly. For an urgent fix I add a worktree instead of stashing my work.`}
