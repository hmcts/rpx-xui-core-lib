import { Task } from '../../../domain/work-allocation/Task';
import { UserInfo } from '../../../domain/user/user-info.model';

export function isTaskAssignedToUser(task: Task, user: UserInfo): boolean {
  return task.task_state?.toLowerCase() !== 'unassigned' && !!task.assignee &&
    (task.assignee === user?.id || task.assignee === user?.uid);
}
