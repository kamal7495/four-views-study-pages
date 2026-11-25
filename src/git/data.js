/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'model',short:'Model',title:`How Git thinks`,
 body:[
  `Git stores snapshots, not diffs. A commit records the full state of the project tree, its parent commit or commits, the author and a message, and it is named by a hash of all of that content.`,
  `History is a directed acyclic graph of immutable commits. A branch is only a movable label pointing at a commit, and [[HEAD]] points at the branch you are on. That is why creating a branch is instant.`],
 analogy:`Commits are immutable nodes named by a content hash, a Merkle DAG. A branch is a mutable reference variable pointing at a node. Changing history means creating new nodes, never editing old ones.`,
 codes:[{file:'Terminal',lang:'sh',code:`git log --oneline --graph --all --decorate
# * 9c0d1e2 (HEAD -> feature) Add greeting
# * a1b2c3d (main) Initial commit

git cat-file -p HEAD       # a commit is: tree, parent, author, message`}],
 say:`A commit is an immutable snapshot named by its hash. A branch is just a pointer to a commit, which makes branching cheap.`},

{id:'areas',short:'Areas',title:`Working tree, index and repository`,
 body:[`Changes move through three areas on the way into history:`],
 items:[
  `[[Working tree]]: the files on disk that you edit.`,
  `[[Index]] (staging area): the exact set of changes the next commit will contain.`,
  `[[Repository]]: the committed history, in the [[.git]] folder.`],
 after:[`Staging lets you build a clean commit out of messy work, using [[git add -p]] to pick individual hunks.`],
 analogy:`The index is a transaction you assemble before committing it, so one commit can contain exactly the changes you chose.`,
 codes:[{file:'Terminal',lang:'sh',code:`git status
git add src/App.java               # stage a whole file
git add -p                         # stage chosen hunks interactively
git diff                           # working tree vs index
git diff --staged                  # index vs last commit
git commit -m "Add login form"
git commit --amend --no-edit       # fold staged changes into the last commit`}],
 say:`Git has three areas: working tree, index and repository. The index lets me shape each commit deliberately.`},

{id:'branches',short:'Branches',title:`Branches and HEAD`,
 body:[
  `Use [[git switch]] to move between branches and [[git restore]] to discard file changes. They replaced the overloaded [[git checkout]], which still works.`,
  `Checking out a commit directly puts you in detached HEAD: you can look around and commit, but no branch points at the new commits, so they are easy to lose. Create a branch before you leave.`],
 analogy:`HEAD is the "current" pointer, like the program counter of your working session. Normally it points at a branch name, and when it points straight at a commit it is detached.`,
 codes:[{file:'Terminal',lang:'sh',code:`git branch                          # list local branches
git switch -c feature/login         # create and switch
git switch main                     # switch back
git branch -vv                      # show upstream and last commit
git branch -d feature/login         # delete if fully merged
git branch -D feature/login         # delete regardless

git switch --detach a1b2c3d         # detached HEAD: inspect an old commit
git switch -c rescue                # keep commits made while detached`}],
 say:`HEAD is where I am. If it is detached, I create a branch before leaving, or the commits become reachable only through the reflog.`},

{id:'remotes',short:'Remotes',title:`Remotes: fetch, pull, push`,
 body:[
  `A remote is another copy of the repository. [[git fetch]] downloads new commits and updates remote-tracking branches such as [[origin/main]], and it changes none of your own branches or files.`,
  `[[git pull]] is fetch plus an integration step: a merge by default, or a rebase with [[--rebase]]. A push is rejected if the remote has commits you lack. Fetch, integrate, then push again. If you must force, use [[--force-with-lease]], which refuses when someone else pushed in the meantime.`],
 analogy:`[[origin/main]] is a read-only cache of the remote's branch. Fetch refreshes the cache, and pull then applies it to your work.`,
 codes:[{file:'Terminal',lang:'sh',code:`git clone ssh://host/project.git
git remote -v
git fetch origin                    # refresh origin/* only
git pull --rebase                   # fetch, then replay my commits on top
git push -u origin feature/login    # first push, set the upstream
git push --force-with-lease         # force only if the remote is where I last saw it`}],
 say:`Fetch only updates my view of the remote. Pull is fetch plus merge or rebase. When forcing, I use force-with-lease.`},

{id:'mergerebase',short:'Merge vs rebase',title:`Merge vs rebase`,
 body:[`Both combine work from two branches. They differ in what they do to history:`],
 items:[
  `[[merge]]: joins the histories with a merge commit that has two parents. History stays exactly as it happened. Non-destructive and safe on shared branches. If the target has not moved, Git simply fast-forwards and adds no commit.`,
  `[[rebase]]: replays your commits one by one on top of the new base. You get a straight line, but every replayed commit is a new commit with a new hash.`,
  `[[merge --squash]]: folds a whole branch into one commit on the target.`],
 after:[`A working rule: rebase your own local branch to bring it up to date, merge to integrate into shared branches, and never rebase commits other people already have. Two views of history explain the debate: a record of what happened (merge) or the story of how the work was made, tidied before publishing (rebase).`,
  `[[rebase --onto]] moves a slice of commits to a new base: with client built on server built on master, git rebase --onto master server client replays only client's own commits (C8 and C9) onto master, leaving server alone. In a local demo, the replayed commits got new hashes (C9 changed from 437c2ac to ef602a5) and server kept its two commits. Rebase also skips a commit whose patch is already upstream: after the same change was cherry-picked onto main, rebasing feature onto main left 1 of its 2 commits.`],
 analogy:`Merge records that two timelines joined. Rebase is like re-applying your patches on a newer snapshot, the same as cherry-picking each commit in order.`,
 codes:[{file:'Terminal',lang:'sh',code:`# merge: bring main into the feature branch (adds a merge commit)
git switch feature
git merge main

# rebase: replay the feature commits on top of main
git switch feature
git rebase main

# then publish with a clean fast-forward
git switch main
git merge --ff-only feature

git merge --no-ff feature           # force a merge commit even when a fast-forward is possible

# move only client's own commits (not server's) onto master
git rebase --onto master server client`}],
 say:`Merge preserves history, and rebase rewrites it into a line. I rebase my own unpublished work and merge shared branches.`},

{id:'conflicts',short:'Conflicts',title:`Resolving merge conflicts`,
 body:[`A conflict happens when both sides changed the same lines. Git stops and leaves markers in the file. The steps are the same for merge, rebase and cherry-pick:`],
 steps:[
  `Run [[git status]]. Files marked "both modified" are the conflicted ones.`,
  `Open each file. The section between [[<<<<<<<]] and [[=======]] is your side, and the section up to [[>>>>>>>]] is the other side.`,
  `Edit the file to the final text you want and delete all three marker lines.`,
  `Run [[git add <file>]] to mark it resolved.`,
  `Continue with [[git merge --continue]], [[git rebase --continue]] or [[git cherry-pick --continue]].`,
  `To back out entirely, use the same command with [[--abort]].`],
 after:[`Careful: during a rebase the words flip. [[--ours]] is the branch you are rebasing onto, and [[--theirs]] is your own commit being replayed.`],
 analogy:`Two people edited the same function. Git cannot pick a winner, so it hands you both versions, and you write the result.`,
 codes:[
  {file:'README.md (what a conflict looks like)',lang:'conflict',code:`<<<<<<< HEAD
# Git Lab (main)
=======
# Git Lab (feature)
>>>>>>> feature/title
Contributing notes`},
  {file:'Terminal',lang:'sh',code:`git status                                   # "both modified: README.md"
git diff --name-only --diff-filter=U         # list unmerged files
git checkout --ours -- README.md             # take one side of the whole file
git checkout --theirs -- README.md           # take the other side
git checkout --conflict=diff3 -- README.md   # recreate markers, showing the common ancestor
git mergetool                                # open your configured merge tool
git config --global rerere.enabled true      # remember resolutions and reuse them`}],
 say:`I read the markers, write the final text, git add it, then continue the merge or rebase. In a rebase, ours and theirs are swapped.`},

{id:'undo',short:'Undo',title:`Undoing things safely`,
 body:[`Pick the undo by asking whether the change is local or already shared:`],
 items:[
  `[[git restore <file>]] discards working-tree changes. [[git restore --staged <file>]] unstages.`,
  `[[git commit --amend]] rewrites the last commit, for local commits only.`,
  `[[git reset]] moves the branch back. [[--soft]] keeps the changes staged, [[--mixed]] (default) keeps them unstaged, [[--hard]] discards them.`,
  `[[git revert <commit>]] adds a new commit that cancels an old one. It is the safe choice for shared history.`,
  `[[git reflog]] lists where HEAD has been, so "lost" commits can be found and restored.`],
 analogy:`Reset is rewinding a tape. Revert is recording a correction on top of it. The reflog is the undo history of the tape itself.`,
 codes:[{file:'Terminal',lang:'sh',code:`git reset --hard HEAD~1        # oops: dropped a commit and its changes
git reflog                     # find where HEAD was before
# f6a7b8c HEAD@{0}: reset: moving to HEAD~1
# 3d4e5f6 HEAD@{1}: commit: Add search
git reset --hard 3d4e5f6       # back to the commit before the mistake

git revert 3d4e5f6             # shared branch: add an inverse commit instead`}],
 say:`On shared history I revert. On local history I can reset or amend. If I lose a commit, the reflog usually still has it.`},

{id:'power',short:'Power tools',title:`Stash, cherry-pick and bisect`,
 body:[
  `[[git stash]] shelves tracked changes so you can switch tasks. [[git cherry-pick]] copies one commit onto the current branch. [[git bisect]] binary-searches history for the commit that introduced a bug. [[git blame]] and [[git log -S]] find who changed a line or when a string appeared.`],
 analogy:`Bisect is binary search over commits: mark one good and one bad, and Git checks out the midpoint for you to test, halving the range each time.`,
 codes:[{file:'Terminal',lang:'sh',code:`git stash push -m "wip login"      # tracked changes only; add -u for untracked files
git stash list
git stash pop                      # apply the newest stash and drop it

git cherry-pick a1b2c3d            # copy one commit onto this branch

git bisect start
git bisect bad                     # the current commit is broken
git bisect good v1.2               # this tag worked
# test, then mark each step with: git bisect good | git bisect bad
git bisect reset                   # finish and go back

git blame -L 10,20 App.java        # who last changed lines 10 to 20
git log -S"discountRate" --oneline # commits that added or removed that string`}],
 say:`Stash to park work, cherry-pick to copy a fix, bisect to find the commit that broke something in logarithmic time.`},

{id:'gerrit',short:'Gerrit',title:`The Gerrit review flow`,
 body:[
  `Gerrit is a code-review server on top of Git. There are no pull-request branches. Each commit you push for review becomes a change, and a change is identified by a [[Change-Id]] footer in its commit message, added by a [[commit-msg]] hook.`,
  `You push to the special ref [[refs/for/<branch>]]. That creates or updates a change and does not move the branch. Amending the commit and pushing again adds a new patchset to the same change. Reviewers vote Code-Review from -2 to +2, CI votes Verified, and Submit merges the change using the project's submit type, such as Fast Forward Only, Merge If Necessary, Rebase If Necessary or Cherry Pick.`],
 analogy:`A Gerrit change is like a pull request that is a single commit, with each push a new revision of it. You amend and rebase instead of stacking fix-up commits.`,
 codes:[{file:'Terminal',lang:'sh',code:`# one time: install the hook that adds the Change-Id footer
# (-O uses the classic scp protocol; OpenSSH 9+ needs it for Gerrit)
scp -O -p -P 29418 you@gerrit.example.com:hooks/commit-msg "$(git rev-parse --git-dir)/hooks/"

git switch -c fix-login origin/main
git commit -m "Fix login redirect"
git push origin HEAD:refs/for/main                  # creates a change, patchset 1

git commit --amend                                  # address review comments
git push origin HEAD:refs/for/main                  # same Change-Id: patchset 2

git push origin HEAD:refs/for/main%topic=login,r=reviewer@example.com
git push origin HEAD:refs/for/main%wip              # upload as work in progress

git fetch origin refs/changes/45/12345/2 && git checkout FETCH_HEAD   # fetch change 12345, patchset 2`}],
 say:`In Gerrit I push to refs/for/main, and the Change-Id footer ties every amend or rebase to the same change as a new patchset.`},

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
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Start a repository`,
 what:`Create a scratch folder so you can experiment freely. Set your identity, add a first commit, and ignore build output.`,
 files:[{name:'Terminal',lang:'sh',code:`mkdir git-lab && cd git-lab
git init -b main
git config user.name "Your Name"
git config user.email "you@example.com"

echo "# Git lab" > README.md
printf "target/\\n*.log\\n" > .gitignore
git add README.md .gitignore
git status
git commit -m "Add README and .gitignore"
git log --oneline`}],
 hood:`[[git add]] copies the current file content into the index. [[git commit]] turns the index into a commit and moves the current branch to it. [[.gitignore]] only affects files Git is not yet tracking. Steps 1 to 7 were run with Git 2.50 (November 2026) and behave as shown; your commit hashes will differ, and labels such as [[(HEAD -> main)]] appear only when the output goes to a terminal, not to a pipe or file.`,
 run:{cmd:`$ git log --oneline
a1b2c3d (HEAD -> main) Add README and .gitignore`}},

{title:`Branch and diverge`,
 what:`Make one commit on a feature branch and a different commit on main, so the histories split.`,
 files:[{name:'Terminal',lang:'sh',code:`git switch -c feature/greeting
echo "hello" > greeting.txt
git add greeting.txt
git commit -m "Add greeting"

git switch main
echo "Contributing notes" >> README.md
git commit -am "Add contributing note"

git log --oneline --graph --all`}],
 hood:`[[git switch -c]] creates a new pointer at the current commit and moves HEAD to it. Each branch then advances on its own. [[-a]] in [[git commit -am]] stages tracked, modified files for you, but never new files.`,
 run:{cmd:`$ git log --oneline --graph --all
* 5e6f7a8 (HEAD -> main) Add contributing note
| * 9c0d1e2 (feature/greeting) Add greeting
|/
* a1b2c3d Add README and .gitignore`}},

{title:`Merge`,
 what:`Bring the feature into main. The histories diverged, so Git creates a merge commit.`,
 files:[{name:'Terminal',lang:'sh',code:`git switch main
git merge feature/greeting --no-edit
git log --oneline --graph`}],
 hood:`The two changes touch different files, so Git combines them automatically with a three-way merge between both tips and their common ancestor. The merge commit has two parents. If [[main]] had not moved, Git would have fast-forwarded and created no commit.`,
 run:{cmd:`$ git merge feature/greeting --no-edit
Merge made by the 'ort' strategy.
 greeting.txt | 1 +

$ git log --oneline --graph
*   b3c4d5e (HEAD -> main) Merge branch 'feature/greeting'
|\\
| * 9c0d1e2 (feature/greeting) Add greeting
* | 5e6f7a8 Add contributing note
|/
* a1b2c3d Add README and .gitignore`}},

{title:`Create and resolve a conflict`,
 what:`Change the same line on two branches, then merge on a scratch branch so you can compare approaches later.`,
 files:[
  {name:'Terminal: set up the conflict',lang:'sh',code:`git switch -c feature/title
printf "# Git Lab (feature)\\nContributing notes\\n" > README.md
git commit -am "Retitle README (feature)"

git switch main
printf "# Git Lab (main)\\nContributing notes\\n" > README.md
git commit -am "Retitle README (main)"

git switch -c try-merge            # scratch branch for the experiment
git merge feature/title            # stops with a conflict`},
  {name:'README.md (after the failed merge)',lang:'conflict',code:`<<<<<<< HEAD
# Git Lab (main)
=======
# Git Lab (feature)
>>>>>>> feature/title
Contributing notes`},
  {name:'Terminal: resolve it',lang:'sh',code:`git status                         # both modified: README.md
printf "# Git Lab\\nContributing notes\\n" > README.md    # write the final text, no markers
git add README.md
git commit --no-edit               # or: git merge --continue

git merge --abort                  # use this instead to give up (before continuing)`}],
 hood:`Both branches changed line 1, so Git cannot choose. It writes both versions into the file and marks the path unmerged in the index. Adding the file clears that mark. Committing (or [[git merge --continue]], which does the same) then creates the merge commit. Your result is the final text, which can be neither side exactly.`,
 run:{cmd:`$ git merge feature/title
Auto-merging README.md
CONFLICT (content): Merge conflict in README.md
Automatic merge failed; fix conflicts and then commit the result.`}},

{title:`Rebase and resolve again`,
 what:`Now do the same integration with a rebase. Drop the scratch branch, then rebase the feature onto main and fast-forward main.`,
 files:[{name:'Terminal',lang:'sh',code:`git switch main
git branch -D try-merge

git switch feature/title
git rebase main                    # stops: same conflict, in the replayed commit

printf "# Git Lab\\nContributing notes\\n" > README.md
git add README.md
GIT_EDITOR=true git rebase --continue    # keep the commit message without opening an editor

git switch main
git merge --ff-only feature/title
git log --oneline --graph`}],
 hood:`A rebase checks out the new base ([[main]]) and applies your commits one at a time, so a conflict appears while one specific commit is being replayed. That is why [[--ours]] means main and [[--theirs]] means your commit here. The replayed commit gets a new hash, and the result is a straight line with no merge commit.`,
 run:{cmd:`$ git rebase main
Auto-merging README.md
CONFLICT (content): Merge conflict in README.md
error: could not apply 7c8d9e0... Retitle README (feature)
hint: Resolve all conflicts manually, mark them as resolved with
hint: "git add/rm <conflicted_files>", then run "git rebase --continue".

$ git log --oneline --graph
* f6a7b8c (HEAD -> main, feature/title) Retitle README (feature)
* 4b5c6d7 Retitle README (main)
*   b3c4d5e Merge branch 'feature/greeting'
...`}},

{title:`Tidy history`,
 what:`Squash noisy work-in-progress commits into one before sharing. This is the everyday use of an interactive rebase.`,
 files:[
  {name:'Terminal: make a messy branch',lang:'sh',code:`git switch -c feature/tidy
echo "one" > notes.txt && git add notes.txt && git commit -m "Add notes"
echo "two" >> notes.txt && git commit -am "wip"
echo "three" >> notes.txt && git commit -am "wip 2"

git rebase -i HEAD~3`},
  {name:'The todo list your editor shows (edit pick to fixup)',lang:'log',code:`pick 1a2b3c4 Add notes
fixup 5d6e7f8 wip
fixup 9a0b1c2 wip 2`},
  {name:'Terminal: other helpers',lang:'sh',code:`git commit --amend --no-edit              # fold staged changes into the last commit
git commit --fixup 1a2b3c4                # mark a commit as a fix for an earlier one
git rebase -i --autosquash 1a2b3c4~1      # reorder and squash the fixups automatically`}],
 hood:`[[pick]] keeps a commit, [[reword]] changes its message, [[squash]] merges into the previous commit and combines messages, [[fixup]] merges and discards the message, and [[drop]] deletes. Everything after the first changed commit is rewritten with new hashes, so do this before pushing a shared branch. [[--autosquash]] moves each fixup up next to its target, so if a later commit changed the same lines, the rebase stops with a conflict; resolve it as in step 5, or [[git rebase --abort]].`,
 run:{cmd:`$ git rebase -i HEAD~3
Successfully rebased and updated refs/heads/feature/tidy.

$ git log --oneline
8d9e0f1 (HEAD -> feature/tidy) Add notes`}},

{title:`Undo mistakes and recover`,
 what:`Throw away a commit on purpose, then bring it back from the reflog.`,
 files:[{name:'Terminal',lang:'sh',code:`git switch main
echo "extra" >> README.md
git commit -am "Add extra line"

git reset --hard HEAD~1            # commit and changes are gone from the log
git reflog                         # but HEAD remembers where it was
git reset --hard HEAD@{1}          # back to "Add extra line"

git revert HEAD --no-edit          # safe way: add a commit that undoes it`}],
 hood:`[[reset]] moves the branch pointer, and [[--hard]] also overwrites your working files. The dropped commit still exists as an object, and the reflog records every place HEAD has been. Entries for commits that no branch points to, like this one, are kept for 30 days by default (90 days for commits a branch still reaches). [[revert]] never rewrites anything, so it is the correct tool once the commit has been pushed.`,
 run:{cmd:`$ git reflog
f6a7b8c HEAD@{0}: reset: moving to HEAD~1
3d4e5f6 HEAD@{1}: commit: Add extra line`}},

{title:`Send a change to Gerrit`,
 what:`Push for review, answer a comment with a new patchset, and update the change when the target branch moves.`,
 files:[{name:'Terminal',lang:'sh',code:`# one time: install the commit-msg hook (adds the Change-Id footer)
# (-O uses the classic scp protocol; OpenSSH 9+ needs it for Gerrit)
scp -O -p -P 29418 you@gerrit.example.com:hooks/commit-msg "$(git rev-parse --git-dir)/hooks/"

git fetch origin
git switch -c fix-login origin/main
# ...edit files...
git commit -am "Fix login redirect"
git push origin HEAD:refs/for/main            # creates the change, patchset 1

# a reviewer asks for a change
git commit -a --amend --no-edit               # keeps the message, so the same Change-Id
git push origin HEAD:refs/for/main            # patchset 2

# main moved on: rebase locally and push again
git fetch origin
git rebase origin/main
git push origin HEAD:refs/for/main            # patchset 3`}],
 hood:`With OpenSSH 9 or newer, [[scp]] needs [[-O]] for the hook download, because Gerrit's SSH server does not speak SFTP. The [[Change-Id]] line in the commit message is how Gerrit matches each push to the same change. Amending and rebasing change the commit hash but keep the footer, so Gerrit records them as new patchsets. The change is submitted from the web UI after the required votes, using the project's submit type. You can also press Rebase in the UI when there is no conflict. Checked against Gerrit 3.14 (November 2026): without [[-O]] the hook download fails with "subsystem request failed"; pushing a commit Gerrit already has is rejected with [[(no new changes)]]; and pushing straight to [[refs/heads/main]] is rejected with [[prohibited by Gerrit: not permitted: update]], because every change goes through review.`,
 run:{cmd:`$ git push origin HEAD:refs/for/main
remote: Processing changes: refs: 1, new: 1, done
remote: SUCCESS
remote:   https://gerrit.example.com/c/project/+/12345 Fix login redirect [NEW]
To ssh://gerrit.example.com:29418/project
 * [new reference]   HEAD -> refs/for/main`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'git-and-gerrit-q-01',short:`What git pull does`,
 q:`What does a plain [[git pull]] do with default settings?`,
 opts:["[[git fetch]] followed by a merge of the upstream branch","[[git fetch]] only, leaving your branch where it was until you merge","[[git fetch]] followed by a rebase of your branch onto the upstream","[[git clone]] into the current folder, replacing the stale copy"],ans:0,
 exp:`Pull is fetch plus an integration step, a merge by default. [[git pull --rebase]], or [[pull.rebase]] in your config, makes that step a rebase. Recent Git versions ask you to choose when the branches have diverged and you set no preference.`},
{id:'git-and-gerrit-q-02',short:`Rebase rewrites commits`,
 q:`You run [[git rebase main]] on your feature branch. What happens to your commits?`,
 opts:["They are replayed onto main as new commits; the old ones become unreachable","They keep the same hashes and are moved onto main by updating their parent pointers","They are merged into one commit on main, with the original messages combined","They are copied to main and stay on the feature branch too, with the same hashes"],ans:0,
 exp:`A commit's hash includes its parent, so putting it on a new base creates a new commit. The old commits are still in the reflog for a while but no branch points at them.`},
{id:'git-and-gerrit-q-03',short:`Force-pushing shared history`,
 q:`Teammates already pulled your branch. You rebase it and run [[git push --force]]. What happens to them?`,
 opts:["Nothing: Git rewrites their copy automatically on the next fetch, because the remote changed","Their history diverges from the remote, so a plain pull can resurrect the old commits","Their clones are deleted and must be cloned again from the remote","The push is always refused until they run [[git pull --force]]"],ans:1,
 exp:`This is why you do not rebase published history. Teammates must reset or rebase their copies onto the new commits. If you must force, use [[--force-with-lease]] and tell them first.`},
{id:'git-and-gerrit-q-04',short:`ours and theirs in a rebase`,
 q:`During [[git rebase main]] on your feature branch, a conflict stops the rebase. What does [[git checkout --theirs file]] take?`,
 opts:["The version from main, which the rebase treats as the current branch while it replays","The version from the commit being replayed, which is your own feature work","The common ancestor of main and the feature branch","The version from the remote tracking branch, if one exists"],ans:1,
 exp:`The meaning flips during a rebase. Git is on main and applies your commits one at a time, so "ours" is the branch being rebased onto and "theirs" is your commit being replayed. In a merge it is the other way round.`},
{id:'git-and-gerrit-q-05',short:`reset modes`,
 q:`What does [[git reset --soft HEAD~1]] do?`,
 opts:[`Removes the last commit and keeps its changes staged`,`Removes the last commit and discards its changes`,`Creates a new commit that undoes the last one`,`Removes the last commit and leaves its changes unstaged`],ans:0,
 exp:`[[--soft]] only moves the branch, so the changes stay staged. [[--mixed]] (the default) also resets the index, leaving changes unstaged. [[--hard]] resets the files too and discards the changes.`},
{id:'git-and-gerrit-q-06',short:`Undoing a pushed commit`,
 q:`A bad commit is already on the shared main branch. What is the safest way to undo its effect?`,
 opts:[`[[git reset --hard HEAD~1]] and force-push`,`[[git revert <commit>]] and a normal push`,`Delete the branch and recreate it`,`[[git rebase -i]] to drop it, then force-push`],ans:1,
 exp:`Revert adds a new commit that cancels the old one, so nobody's history is rewritten. The other options rewrite shared history.`},
{id:'git-and-gerrit-q-07',short:`Recover with the reflog`,
 q:`You ran [[git reset --hard HEAD~3]] by mistake. The commits no longer show in [[git log]]. How do you get them back?`,
 opts:["They are gone for good: a hard reset deletes the commit objects","Find them in [[git reflog]] and run [[git reset --hard <hash>]]","Run [[git revert HEAD]], which undoes the reset and restores them","Run [[git gc]] to rebuild the history from the remaining objects"],ans:1,
 exp:`The commit objects still exist, and the reflog records where HEAD was. Entries for commits that no branch points to are kept for 30 days by default (90 days for reachable ones), which is long enough for most mistakes. [[git gc]] would eventually delete unreachable commits, not restore them.`},
{id:'git-and-gerrit-q-08',short:`What stash saves`,
 q:`You have a modified tracked file and a new untracked file. What does a plain [[git stash]] save?`,
 opts:["Both files, because stash saves the whole working directory","Only the modified tracked file; add [[-u]] to include the untracked one","Only the untracked file, because tracked changes stay in the index","Nothing: stash refuses to run without a message when files are untracked"],ans:1,
 exp:`By default stash saves changes to tracked files. [[git stash -u]] includes untracked files, and [[-a]] includes ignored ones too.`},
{id:'git-and-gerrit-q-09',short:`What refs/for does`,
 q:`What does [[git push origin HEAD:refs/for/main]] do on a Gerrit server?`,
 opts:["It moves [[main]] to your commit, bypassing the review","It creates or updates a change for review and does not move [[main]]","It creates a branch called [[for/main]] on the remote for your commits","It submits the change to main once CI has passed"],ans:1,
 exp:`[[refs/for/<branch>]] is a magic ref that Gerrit uses to open changes. The branch only moves when a reviewer approves and someone submits the change.`},
{id:'git-and-gerrit-q-10',short:`How Gerrit tracks a change`,
 q:`You amend a commit after review comments and push to [[refs/for/main]] again. How does Gerrit know it is a new patchset of the same change?`,
 opts:["By the local branch name you pushed from","By the [[Change-Id]] footer in the commit message, which an amend keeps","By the commit hash, which an amend keeps because the content is similar","By your username and the commit's subject line"],ans:1,
 exp:`An amend or rebase changes the hash, so the hash cannot identify the change. The Change-Id footer, added by the commit-msg hook, is stable across rewrites.`},
{id:'git-and-gerrit-q-11',short:`Pushing tags`,
 q:`You run [[git tag -a v2.0 -m "v2"]] and then a plain [[git push]]. Does the remote have the tag?`,
 opts:["Yes: tags always travel with the commits they point at, so a normal push carries them","No: push it explicitly with [[git push origin v2.0]], or use [[--follow-tags]]","Only if it is a lightweight tag; annotated tags need a separate push","Only after the remote runs [[git fetch]] against your repository"],ans:1,
 exp:`A plain push sends branches, not tags. Push a tag by name, push all tags with [[--tags]], or use [[--follow-tags]] to send annotated tags that point at the commits being pushed.`},
{id:'git-and-gerrit-q-12',short:`Squash merge`,
 q:`What does [[git merge --squash feature]] leave you with?`,
 opts:["A merge commit with two parents, one on main and one on the feature branch, as usual","The feature's changes staged on main, with no commit and no link to its history","The feature branch deleted, because its commits have been absorbed","A fast-forward, moving main to the tip of the feature branch"],ans:1,
 exp:`You then run [[git commit]] to make one ordinary commit. Because it has a single parent, Git does not consider the feature branch merged, so [[git branch -d feature]] refuses. Use [[-D]] once you are sure.`},
{id:'git-and-gerrit-q-13',short:`Discarding file changes`,
 q:`Which command discards your uncommitted changes to [[App.java]]?`,
 opts:[`[[git restore App.java]]`,`[[git switch App.java]]`,`[[git reset App.java]]`,`[[git stash App.java]]`],ans:0,
 exp:`[[restore]] works on files and [[switch]] works on branches. [[git reset App.java]] only unstages the file and leaves your edits in place.`},
{id:'git-and-gerrit-q-14',short:`Automated bisect`,
 q:`[[./test.sh]] exits 0 when the build is good and non-zero when it is bad. How do you let Git run the whole bisect?`,
 opts:["Mark one good and one bad commit, then run [[git bisect run ./test.sh]]","Run [[git bisect auto]] and let Git find the test script by itself","Run [[git log --bisect ./test.sh]] to list the commits that fail the script","It cannot be automated; bisect needs a person to judge each commit"],ans:0,
 exp:`[[git bisect run]] checks out each midpoint, runs the script and marks the commit from its exit code. Exit code 125 means "cannot test, skip this commit".`},
{id:'git-and-gerrit-q-15',short:`Gerrit relation chain`,
 q:`You push two dependent commits, A then B, in one push to [[refs/for/main]]. What does Gerrit create?`,
 opts:["One change containing both commits, reviewed together","Two changes in a relation chain: B depends on A and cannot be submitted first","An error, because Gerrit allows only one commit per push to [[refs/for]]","A merge commit on main combining the two commits, created by Gerrit when they are submitted"],ans:1,
 exp:`Every commit with its own Change-Id becomes its own change. Gerrit shows them as a relation chain, and B can only be submitted once A has been.`},
{id:'git-and-gerrit-q-16',short:`Merge vs rebase`,q:`A feature branch is pushed and teammates have pulled it. Compare rebasing it onto main with merging main into it.`,
 opts:["Rebase: tidy history, and Git protects teammates' copies automatically","Both rewrite the pushed commits, so neither is safe once teammates pulled","Merge: keeps the pushed commits intact; rebasing rewrites shared history","Rebase: merging main into a pushed branch is blocked by the remote"],ans:2,
 exp:`Rebasing creates new commits with new hashes, which diverges from copies your teammates already have. Merging adds a commit and leaves the shared history alone.`},
{id:'git-and-gerrit-q-17',short:`rebase --onto`,q:`client was built on server, which was built on master. Which command replays only client's own commits onto master?`,
 opts:["git rebase --onto master server client", "git rebase master client, with no other arguments given", "git merge --squash server into client, then rebase it", "git cherry-pick master..server, then reset client to it"],ans:0,
 exp:`--onto takes the new base, the old base and the branch: it replays the commits after server up to client onto master. In a local demo the replayed commits got new hashes and server was left alone.`},
{id:'git-and-gerrit-q-18',short:`Rebase and duplicates`,q:`You rebase feature onto main after the same change was cherry-picked onto main. What happens to that commit?`,
 opts:["It is skipped, since its patch is already in main", "It is applied twice, which creates a duplicate commit", "The rebase stops with a conflict that must be fixed", "It is moved to the end of the branch unchanged"],ans:0,
 exp:`Rebase skips commits whose patch is already upstream: in the lab feature went from 2 commits above main to 1.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'git-and-gerrit-d-01',title:`Push rejected`,
 symptom:`! [rejected]        main -> main (non-fast-forward)
error: failed to push some refs to 'origin'
hint: Updates were rejected because the tip of your current branch is behind
hint: its remote counterpart.`,
 file:`Terminal`,lang:`sh`,code:`git commit -am "Fix rounding"
git push                          # look here`,
 opts:["The remote has commits you do not have, so the push is not a fast-forward","Run [[git push --force]] so your local main replaces the remote one and the error goes away","Delete your local [[main]] and clone again before pushing your change","Run [[git gc]] to compact the objects that the remote rejected"],ans:0,
 exp:`A push must be a fast-forward of the remote branch. Someone else pushed first, so bring their commits in, resolve any conflicts, and push again. Forcing would erase their work.`},
{id:'git-and-gerrit-d-02',title:`Commits vanished after switching`,
 symptom:`Two commits made earlier are not in the log of any branch.
Before that, this appeared:
You are in 'detached HEAD' state. You can look around, make experimental changes and commit them...`,
 file:`Terminal`,lang:`sh`,code:`git checkout a1b2c3d              # detached HEAD
# ...made two commits...
git switch main                   # look here: nothing points at those commits now`,
 opts:["The commits were made on a detached HEAD, and no branch points at them","They were deleted by [[git switch]] and cannot be recovered from this clone","Run [[git revert main]] to bring the detached commits back onto the branch","Run [[git stash pop]]: switching away stashed the commits automatically"],ans:0,
 exp:`Commits made on a detached HEAD are only reachable from the reflog until a branch points at them. Create a branch at the newest one. Next time, run [[git switch -c name]] before committing.`},
{id:'git-and-gerrit-d-03',title:`Stuck in the middle of a rebase`,
 symptom:`error: could not apply 7c8d9e0... Retitle README (feature)

$ git status
interactive rebase in progress; onto 4b5c6d7
Unmerged paths:
  both modified:   README.md`,
 file:`Terminal`,lang:`sh`,code:`git rebase main                   # stopped here`,
 opts:["Fix the file, run [[git add README.md]], then [[git rebase --continue]]","Run [[git commit]] with the markers in place, then [[git push --force]]","Run [[git reset --hard]] and keep going; the rebase re-applies the change","Delete the [[.git]] folder and clone again to escape the rebase"],ans:0,
 exp:`A rebase stops at each conflicting commit. Resolve and stage it, then continue. Abort puts the branch back exactly as it was before the rebase started.`},
{id:'git-and-gerrit-d-04',title:`Committed on the wrong branch`,
 symptom:`Three feature commits were made on main by mistake. They are not pushed yet.
origin/main is still correct.`,
 file:`Terminal`,lang:`sh`,code:`git branch
# * main
git log --oneline origin/main..main     # shows the 3 commits`,
 opts:["Create a branch at the current commit, then move main back to [[origin/main]]","Run [[git revert]] on all three commits and push the reverts, then redo the work on a branch","Copy the three files out, then clone again and paste them into a branch","Run [[git push --force]] so main on the remote matches your local main"],ans:0,
 exp:`The commits stay safe on the new branch, and main goes back to the remote's state. This is fine only because the commits are not pushed. Check that your working tree is clean first, since [[--hard]] discards uncommitted changes.`},
{id:'git-and-gerrit-d-05',title:`Ignored folder still tracked`,
 symptom:`node_modules/ shows up in git status and in every diff, even though it is listed in .gitignore.`,
 file:`.gitignore and Terminal`,lang:`sh`,code:`# .gitignore
node_modules/

git status                       # still lists node_modules changes`,
 opts:["The folder was committed before it was ignored, so Git still tracks it","Add the folder to [[.gitignore]] twice, once with and once without a slash","Run [[git clean -fd]] to remove the tracked folder from the repository","Run [[git gc]] to drop the folder from the index"],ans:0,
 exp:`[[.gitignore]] only affects untracked files. Files already in the index stay tracked until you remove them from it. [[--cached]] removes them from Git without deleting them from disk.`},
{id:'git-and-gerrit-d-06',title:`Gerrit: missing Change-Id`,
 symptom:`remote: ERROR: missing Change-Id in message footer
 ! [remote rejected] HEAD -> refs/for/main (commit abc1234: missing Change-Id in message footer)`,
 file:`Terminal`,lang:`sh`,code:`git commit -m "Fix login redirect"
git push origin HEAD:refs/for/main      # look here`,
 opts:["The commit-msg hook is not installed, so the commit has no [[Change-Id]] footer","Add the footer by hand with any random text; Gerrit only checks that the prefix is present","Push to [[refs/heads/main]] instead, which does not need a [[Change-Id]]","Run [[git gc]] so Git regenerates the commit message with the footer"],ans:0,
 exp:`The server requires a Change-Id on every commit. The hook adds one when you commit or amend. The commit was made before the hook existed, so amend it. Typing a made-up value would not match the format the server expects.`},
{id:'git-and-gerrit-d-07',title:`Gerrit: direct push refused`,
 symptom:` ! [remote rejected] main -> main (prohibited by Gerrit: ref update access denied)`,
 file:`Terminal`,lang:`sh`,code:`git push origin main                    # look here`,
 opts:["Direct pushes to the branch are not allowed; push to [[refs/for/main]] instead","Use [[--force]], since the branch is protected against non-fast-forward pushes","Ask for a larger repository quota; the push exceeded the storage limit","Switch from SSH to HTTPS, which has the permission to update branches"],ans:0,
 exp:`On Gerrit, most people have no right to update the branch directly. Changes go through review, and the submit step moves the branch. Forcing or changing protocol does not change that permission.`}
];
