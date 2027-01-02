import { computeSummary } from "./compute";
import type { Report } from "./data";
import { date, number, t, time } from "./labels";
import "./compute.css";

function percent(value?: number) {
  if (value === undefined) return "—";
  return (value > 0 && value < 0.1 ? "<" + number(0.1) : number(value)) + "%";
}

function bound(ms?: number) {
  if (ms === undefined) return "—";
  if (ms === Infinity) return t(">5 мин", ">5 min", ">5 分");
  return "≤" + (ms < 1000 ? number(ms) + t(" мс", " ms", " 毫秒") : number(ms / 1000) + t(" с", " s", " 秒"));
}

function Load({ title, data }: { title: string; data?: { mean?: number; at: number; stale: boolean } }) {
  return (
    <>
      <h3>{title}</h3>
      <div className="compute-reading">
        <strong>{percent(data?.mean)}</strong>
        <span>{t("в среднем", "average", "平均值")}</span>
      </div>
      <div className="compute-meter" aria-hidden="true">
        <div style={{ width: (data?.mean ?? 0) + "%" }} />
      </div>
      {!data ? (
        <p>{t("Нет замеров за период", "No samples in this period", "本时段无测量数据")}</p>
      ) : (
        <small className={data.stale ? "compute-stale" : undefined}>
          {data.stale
            ? t("Устарело", "Stale", "已过期") + " · " + date(data.at * 1000)
            : t("Замер", "Sample", "采样")}
          {" · "}
          {time(data.at * 1000)} UTC
        </small>
      )}
    </>
  );
}

function ReplyTime({ name, data }: { name: string; data: { total: number; p50?: number; p95?: number } }) {
  return (
    <tr>
      <th scope="row">{name}</th>
      <td>{number(data.total)}</td>
      <td>{bound(data.p50)}</td>
      <td>{bound(data.p95)}</td>
    </tr>
  );
}

export function ComputePanel({ report }: { report: Report }) {
  const { gpu, relay, guide, tutor } = computeSummary(report);
  return (
    <section className="card pulse-compute">
      <h2>{t("Нагрузка и время ответа", "Utilization and reply times", "负载与响应时间")}</h2>
      <div className="compute-grid">
        <div>
          <Load title={t("GPU проводника", "Guide GPU", "向导 GPU")} data={gpu} />
          {gpu && (
            <dl>
              <div>
                <dt>{t("Последний замер", "Last reading", "最近一次测量")}</dt>
                <dd>{percent(gpu.last)}</dd>
              </div>
              <div>
                <dt>{t("Пик", "Peak", "峰值")}</dt>
                <dd>{percent(gpu.peak)}</dd>
              </div>
              <div>
                <dt>{t("Замеров", "Samples", "采样次数")}</dt>
                <dd>{number(gpu.samples)}</dd>
              </div>
            </dl>
          )}
          <p>
            {t(
              "Вся видеокарта, включая другие приложения.",
              "Whole GPU, including other apps.",
              "整张显卡，包括其他应用。"
            )}
          </p>
        </div>
        <div>
          <Load
            title={t("Занятость учебных слотов", "Tutor slot occupancy", "教学任务槽占用率")}
            data={relay}
          />
          {relay && (
            <dl>
              <div>
                <dt>{t("Занято слотов", "Busy slots", "已占用任务槽")}</dt>
                <dd>
                  {number(relay.busy)} / {number(relay.slots)}
                </dd>
              </div>
              <div>
                <dt>{t("В очереди", "Queued", "排队中")}</dt>
                <dd>{number(relay.waiting)}</dd>
              </div>
              <div>
                <dt>{t("Пик очереди", "Peak queue", "排队峰值")}</dt>
                <dd>{number(relay.peakWaiting)}</dd>
              </div>
            </dl>
          )}
          <p>
            {t(
              "Один слот принимает одно задание.",
              "Each slot handles one task at a time.",
              "每个任务槽一次可处理一个任务。"
            )}
          </p>
        </div>
        <div>
          <h3>{t("Время до отправки ответа", "Time to send a reply", "发送回复耗时")}</h3>
          <table>
            <thead>
              <tr>
                <th scope="col">{t("Сервис", "Service", "服务")}</th>
                <th scope="col">{t("Ответов", "Replies", "回复")}</th>
                <th scope="col">p50</th>
                <th scope="col">p95</th>
              </tr>
            </thead>
            <tbody>
              <ReplyTime name="Orbit Kitten" data={guide} />
              <ReplyTime name={t("Занятия", "Tutor", "教学")} data={tutor} />
            </tbody>
          </table>
          <p>
            {t(
              "За это время сервер отправил 50% и 95% ответов соответственно. Включено ожидание в очереди.",
              "Upper time bounds for 50% and 95% of replies sent by the server, including queue time.",
              "服务器发出 50% 和 95% 回复的时间上限，含排队。"
            )}
          </p>
          <div className="compute-results">
            <strong>Orbit Kitten</strong>
            <span>
              Kepos <b>{number(guide.kepos)}</b>
            </span>
            <span>
              {t("Другие ответы", "Other replies", "其他回复")} <b>{number(guide.other)}</b>
            </span>
            <span>
              {t("Без ответа", "Unanswered", "未回复")} <b>{number(guide.unavailable)}</b>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
