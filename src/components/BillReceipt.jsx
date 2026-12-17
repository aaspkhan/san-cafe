import { fmtDateTime, money } from '../lib/format'

export default function BillReceipt({ bill, settings }) {
  const sym = settings.currency_symbol || '₹'
  return (
    <div className="receipt">
      <h2>{settings.cafe_name}</h2>
      <div className="c">{settings.address}</div>
      <div className="c">Ph: {settings.phone}</div>
      <hr />
      <table>
        <tbody>
          <tr><td>Bill No: <b>{bill.bill_no}</b></td><td className="r">Table {bill.table_id}</td></tr>
          <tr><td colSpan={2}>Date: {fmtDateTime(bill.created_at)}</td></tr>
          <tr><td colSpan={2}>Customer: {bill.customer_name}</td></tr>
        </tbody>
      </table>
      <hr />
      <table>
        <thead>
          <tr><th style={{ textAlign: 'left' }}>Item</th><th className="r">Qty</th><th className="r">Rate</th><th className="r">Amt</th></tr>
        </thead>
        <tbody>
          {(bill.items || []).map((it, i) => (
            <tr key={i}>
              <td>{it.name}</td>
              <td className="r">{it.qty}</td>
              <td className="r">{Number(it.price).toFixed(2)}</td>
              <td className="r">{Number(it.amount).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr />
      <table>
        <tbody>
          <tr><td>Subtotal</td><td className="r">{Number(bill.subtotal).toFixed(2)}</td></tr>
          {Number(bill.discount) > 0 && <tr><td>Discount</td><td className="r">-{Number(bill.discount).toFixed(2)}</td></tr>}
          {Number(bill.round_off) !== 0 && <tr><td>Round off</td><td className="r">{Number(bill.round_off).toFixed(2)}</td></tr>}
          <tr className="big"><td>TOTAL</td><td className="r">{money(bill.total, sym)}</td></tr>
        </tbody>
      </table>
      <hr />
      <div className="c">
        {bill.payment_status === 'paid'
          ? <b>PAID · {String(bill.payment_method || '').toUpperCase()}</b>
          : <b>PAYMENT PENDING</b>}
      </div>
      <div className="c" style={{ marginTop: 8 }}>{settings.bill_footer}</div>
    </div>
  )
}
