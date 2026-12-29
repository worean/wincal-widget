-- 기본 행. 스키마의 기본값(typeId, priorityId, statusId, authorId = 1)이 가리키는 1번 행을 만든다.
-- 값은 지금 앱의 기본값과 같다(src/shared/issues.ts 의 이름, src/shared/types.ts 의 DEFAULT_ISSUE_HIERARCHY).
-- Prisma 가 만든 것이 아니라 직접 쓴 마이그레이션이다.

-- 이 PC 의 사용자(작성자 칸의 기본값)
INSERT INTO "User" ("id", "email", "name", "updatedAt") VALUES
  (1, 'local@wincal.invalid', NULL, CURRENT_TIMESTAMP);

-- 이슈 유형: 1번(일감)이 기본값. order 는 화면에 보이는 순서
INSERT INTO "IssueType" ("id", "name", "key", "isSystem", "order") VALUES
  (1, '일감', 'task', true, 2),
  (2, '에픽', 'epic', true, 0),
  (3, '스토리', 'story', true, 1),
  (4, '버그', 'bug', true, 3),
  (5, '하위 일감', 'subtask', true, 4);

-- 유형 구조: 에픽 > 스토리·일감·버그·하위 일감, 스토리 > 일감·버그·하위 일감, 일감 > 하위 일감
INSERT INTO "IssueTypeHierarchy" ("parentTypeId", "childTypeId") VALUES
  (2, 3), (2, 1), (2, 4), (2, 5),
  (3, 1), (3, 4), (3, 5),
  (1, 5);

-- 우선순위: 1번(보통)이 기본값. level 이 클수록 높다
INSERT INTO "IssuePriority" ("id", "name", "key", "level", "isSystem") VALUES
  (1, '보통', 'medium', 3, true),
  (2, '매우 높음', 'highest', 5, true),
  (3, '높음', 'high', 4, true),
  (4, '낮음', 'low', 2, true),
  (5, '매우 낮음', 'lowest', 1, true);

-- 상태: 1번(할 일)이 기본값. order 는 보드의 칸 순서(백로그가 맨 앞)
--   백로그: 개발 결정이 나지 않은 이슈(진행할지 확정되지 않음). 단순한 요구사항·건의는 여기에 기록만 한다
--   할 일: 개발이 결정되어 진행할 이슈. 백로그의 이슈는 개발이 결정되면 할 일로 바꾼다
INSERT INTO "IssueStatus" ("id", "name", "key", "category", "isSystem", "order") VALUES
  (1, '할 일', 'todo', 'TODO', true, 1),
  (2, '진행 중', 'doing', 'IN_PROGRESS', true, 2),
  (3, '완료', 'done', 'DONE', true, 3),
  (4, '백로그', 'backlog', 'BACKLOG', true, 0);
