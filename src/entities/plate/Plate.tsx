import DummyQrCode from "./DummyQrCode.tsx";
import MercosulLogo from "./MercosulLogo.tsx";
import "./Plate.css";

type PlateProps = {
  plate?: string;
  country?: string;
  code?: string;
};

export default function Plate({
  plate = "",
  country = "",
  code = ""
}: PlateProps) {
  const isBrazil = code === "BR";

  return (
    <div className="plate">
      <div className="plate-band">
        <MercosulLogo spelling={isBrazil ? "Mercosul" : "Mercosur"} />
        <span className="plate-country">{country}</span>
        {code && (
          <img className="plate-flag" src={`/flags/${code}.svg`} alt="" />
        )}
      </div>
      <div className="plate-number">{plate}</div>
      {isBrazil && (
        <>
          <DummyQrCode className="plate-qr" />
          <span className="plate-br">BR</span>
        </>
      )}
    </div>
  );
}
