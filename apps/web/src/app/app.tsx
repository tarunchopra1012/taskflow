import { useEffect, useState } from 'react';
import { Route, Routes, Link } from 'react-router-dom';
import { Button } from '@taskflow/ui';
import { tasksApi } from '@taskflow/data-access';
import { Task, TaskStatus } from '@taskflow/types';
import { formatDate } from '@taskflow/utils';

const COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: TaskStatus.Todo, label: 'To Do' },
  { status: TaskStatus.InProgress, label: 'In Progress' },
  { status: TaskStatus.Done, label: 'Done' },
];

function TaskBoard() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    tasksApi
      .getAll()
      .then(setTasks)
      .catch((err) => setError(err?.message ?? 'Failed to load tasks'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  return (
    <section>
      <h1>TaskFlow</h1>
      <Button variant="primary" loading={loading} onClick={load}>
        Refresh tasks
      </Button>
      {error && <p role="alert">{error}</p>}
      <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
        {COLUMNS.map((col) => (
          <div key={col.status} style={{ flex: 1 }}>
            <h2>{col.label}</h2>
            <ul>
              {tasks
                .filter((t) => t.status === col.status)
                .map((t) => (
                  <li key={t.id}>
                    <strong>{t.title}</strong> — {formatDate(t.createdAt)}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export function App() {
  return (
    <div>
      <nav role="navigation">
        <ul>
          <li>
            <Link to="/">Board</Link>
          </li>
          <li>
            <Link to="/about">About</Link>
          </li>
        </ul>
      </nav>
      <Routes>
        <Route path="/" element={<TaskBoard />} />
        <Route path="/about" element={<p>TaskFlow — NX monorepo POC.</p>} />
      </Routes>
    </div>
  );
}

export default App;
