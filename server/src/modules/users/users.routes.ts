import { Router } from 'express';
import type { Pool } from '../../db/pool.ts';
import { createUsersController } from './users.controller.ts';

export function createUsersRouter(pool: Pool): Router {
  const controller = createUsersController(pool);
  return Router()
    .get('/', controller.show)
    .patch('/', controller.change)
    .put('/password', controller.changePassword)
    .delete('/', controller.delete)
    .delete('/discoveries', controller.clearHistory)
    .get('/passport', controller.passport)
    .get('/badges', controller.badges);
}
