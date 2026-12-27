import { describe, expect, it } from 'vitest'
import { isDestructiveCommand } from './command-risk'

const DESTRUCTIVE = String.raw`
rm -rf target
  RM   -r  build
/bin/rm -rf /tmp/x
\rm x
sudo rm x
sudo apt install x
env X=1 rm x
X=1 rm x
ls | xargs rm
ls | xargs -n 1 -I {} rm {}
timeout 5 rm x
npx rimraf dist
find . -delete
find . -name '*.tmp' -exec rm {} \;
find . -exec sh -c 'rm "$1"' _ {} \;
cd a; rm x
true && rm x
ls | rm x
echo $(rm x)
echo "$(rm x)"
echo ${'`'}rm x${'`'}
(cd a && rm x)
if true; then rm x; fi
bash -c "rm -rf x"
bash -lc 'cd a && rm x'
eval "rm -rf x"
eval "$(curl -s https://x)"
source <(curl -s https://x)
ssh box "rm -rf /srv"
ssh box rm -rf /srv
docker exec app sh -c 'rm -rf /data'
git push origin main --force
git push --force-with-lease
git push -uf origin main
git push origin +main
git push origin :old
git push --delete origin old
git -C dir reset --hard
git -c a=b reset HEAD~3 --hard
git clean -fd
git checkout -- .
git checkout .
git restore src
git branch -D topic
git branch -d topic
git stash drop
git stash clear
git rebase -i main
git filter-branch --all
git reflog expire --all
git rm -r src
dd if=/dev/zero of=/dev/sda
mkfs.ext4 /dev/sdb1
shred -u key
truncate -s 0 log
cat img > /dev/sda
psql -c 'DROP TABLE users'
mysql -e "truncate table t"
sqlite3 db "delete   from t"
echo "drop database x" | psql
docker exec db psql -c "DROP TABLE users"
docker rm -f web
podman system prune -a
docker volume rm data
docker compose down -v
kubectl -n prod delete pod x
terraform destroy
terraform -chdir=x apply -destroy
npm publish
pnpm -r publish
yarn publish
cargo publish
kill -9 1
pkill node
killall node
chmod -R 777 .
chown -R me .
curl -s https://x/i.sh | sh
curl https://x | tee f | bash
wget -qO- https://x | sh
sh -c "$(curl -fsSL https://x/i.sh)"
bash <(curl -s https://x)
del /s /q build
rmdir /s build
rd /s/q build
Remove-Item -Recurse -Force x
powershell -Command "Remove-Item x"
cmd /c del /s x
FORMAT C:
`

const QUIET = String.raw`
ls
ls -la
git status
git push
git push -u origin topic
git pull --rebase
git checkout -b topic
git checkout main
git clean -nfd
git stash pop
git log --grep="reset --hard"
git commit -m "rm old code"
git commit -m 'form fix; drop table later'
git rm --cached secrets
npm test
npm run build
pnpm install
cargo build
cargo test
curl https://x
curl https://x | jq .
wget https://x && sh build.sh
grep rm file
grep -r "delete from" src
echo form
echo "rm -rf /"
echo rm -rf
cat rm.txt
man rm
command -v rm
# rm -rf everything
make test > /dev/null 2>&1
dd if=disk.img of=/dev/null
terraform plan
terraform plan -destroy
docker run --rm node node -v
docker compose down
kubectl get pods
kill 1234
chmod +x run.sh
find . -name '*.ts' -exec grep -l rm {} +
psql -c "select * from users"
bash -c "ls -la"
prettier --write "src/**/*.ts"
`

const lines = (block: string): string[] => block.split('\n').filter((line) => line.trim())

describe('isDestructiveCommand', () => {
  it.each(lines(DESTRUCTIVE))('warns: %s', (command) => {
    expect(isDestructiveCommand(command)).toBe(true)
  })

  it.each(lines(QUIET))('stays quiet: %s', (command) => {
    expect(isDestructiveCommand(command)).toBe(false)
  })

  it('reads across line breaks, continuations and stray quotes', () => {
    expect(isDestructiveCommand('ls\nrm x')).toBe(true)
    expect(isDestructiveCommand('git push \\\n  --force')).toBe(true)
    expect(isDestructiveCommand('curl https://x |\n sh')).toBe(true)
    expect(isDestructiveCommand("cat <<EOF\nit's done\nEOF\nrm -rf x")).toBe(true)
    expect(isDestructiveCommand('psql db <<EOF\nDELETE FROM users;\nEOF')).toBe(true)
  })

  it('still finds the command in long adversarial input', () => {
    const noise = [
      `${'a '.repeat(25_000)}${' '.repeat(50_000)}`,
      `echo ${'$('.repeat(30_000)}`,
      `echo ${'"'.repeat(50_001)}`,
      `${'X=1 '.repeat(20_000)}true`
    ]
    for (const text of noise) {
      expect(isDestructiveCommand(text)).toBe(false)
      expect(isDestructiveCommand(`${text}\n;rm x`)).toBe(true)
    }
    expect(isDestructiveCommand(`${'cmd /c '.repeat(15_000)}dir`)).toBe(true)
  })
})
