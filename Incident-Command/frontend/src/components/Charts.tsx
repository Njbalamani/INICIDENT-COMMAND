import { Bar, Doughnut, Line } from 'react-chartjs-2';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  type ChartOptions
} from 'chart.js';

ChartJS.register(ArcElement, BarElement, CategoryScale, Filler, Legend, LinearScale, LineElement, PointElement, Title, Tooltip);

const textColor = '#a7b0d0';
const gridColor = 'rgba(148, 163, 214, 0.12)';

const lineOptions: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: { backgroundColor: '#111633', borderColor: 'rgba(139, 132, 246, 0.4)', borderWidth: 1, padding: 12 }
  },
  scales: {
    x: { ticks: { color: textColor }, grid: { color: gridColor } },
    y: { beginAtZero: true, ticks: { color: textColor, precision: 0 }, grid: { color: gridColor } }
  }
};

const barOptions: ChartOptions<'bar'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: { backgroundColor: '#111633', borderColor: 'rgba(56, 189, 248, 0.4)', borderWidth: 1, padding: 12 }
  },
  scales: {
    x: { ticks: { color: textColor }, grid: { display: false } },
    y: { beginAtZero: true, ticks: { color: textColor, precision: 0 }, grid: { color: gridColor } }
  }
};

const doughnutOptions: ChartOptions<'doughnut'> = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '72%',
  plugins: {
    legend: { position: 'bottom', labels: { color: textColor, boxWidth: 10, padding: 16 } },
    tooltip: { backgroundColor: '#111633', borderColor: 'rgba(139, 132, 246, 0.4)', borderWidth: 1, padding: 12 }
  }
};

export function TrendChart({ labels, values }: { labels: string[]; values: number[] }) {
  return (
    <div className="chart-frame">
      <Line
        options={lineOptions}
        data={{
          labels,
          datasets: [{
            label: 'Incidents',
            data: values,
            borderColor: '#8b5cf6',
            backgroundColor: 'rgba(139, 92, 246, 0.22)',
            pointBackgroundColor: '#38bdf8',
            pointBorderColor: '#0b1024',
            pointRadius: 4,
            pointHoverRadius: 6,
            tension: 0.4,
            fill: true
          }]
        }}
      />
    </div>
  );
}

export function DepartmentChart({ labels, values }: { labels: string[]; values: number[] }) {
  return (
    <div className="chart-frame">
      <Bar
        options={barOptions}
        data={{
          labels,
          datasets: [{
            label: 'Incidents',
            data: values,
            backgroundColor: ['#8b5cf6', '#6366f1', '#3b82f6', '#38bdf8', '#22d3ee', '#a78bfa'],
            borderRadius: 10,
            borderSkipped: false,
            maxBarThickness: 42
          }]
        }}
      />
    </div>
  );
}

export function RecoveryChart({ labels, values }: { labels: string[]; values: number[] }) {
  return (
    <div className="chart-frame">
      <Bar
        options={{ ...barOptions, indexAxis: 'y' }}
        data={{
          labels,
          datasets: [{
            label: 'Progress %',
            data: values,
            backgroundColor: 'rgba(56, 189, 248, 0.75)',
            borderColor: '#38bdf8',
            borderWidth: 1,
            borderRadius: 8,
            maxBarThickness: 22
          }]
        }}
      />
    </div>
  );
}

export function StatusChart({ values, labels }: { labels: string[]; values: number[] }) {
  return (
    <div className="chart-frame chart-frame-square">
      <Doughnut
        options={doughnutOptions}
        data={{
          labels,
          datasets: [{
            data: values,
            backgroundColor: ['#8b5cf6', '#38bdf8', '#22c55e', '#f59e0b', '#ef4444'],
            borderColor: '#0b1024',
            borderWidth: 3
          }]
        }}
      />
    </div>
  );
}
