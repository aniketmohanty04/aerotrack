import React from 'react';
import { AQIInfo } from '../types';
import {
  HeartPulse,
  Wind,
  Shield,
  Home,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
} from 'lucide-react';

interface RecommendationsProps {
  aqiValue: number | null;
  aqiInfo: AQIInfo;
}

interface ActionCard {
  title: string;
  advice: string;
  category: 'outdoor' | 'ventilation' | 'mask' | 'sensitive' | 'general';
  status: 'safe' | 'caution' | 'danger';
  icon: React.ReactNode;
}

export const Recommendations: React.FC<RecommendationsProps> = ({ aqiValue, aqiInfo }) => {
  const getGuidance = (aqi: number | null): ActionCard[] => {
    if (aqi === null) {
      return [
        {
          title: 'General Health',
          advice: 'Awaiting current air quality indices for this geographic coordinate.',
          category: 'general',
          status: 'caution',
          icon: <HelpCircle className="w-5 h-5" />,
        },
      ];
    }

    if (aqi <= 50) {
      return [
        {
          title: 'Outdoor Activities',
          advice: 'Enjoy outdoor activities. Ideal conditions for exercise, walking, and sports.',
          category: 'outdoor',
          status: 'safe',
          icon: <Wind className="w-5 h-5 text-emerald-400" />,
        },
        {
          title: 'Home Ventilation',
          advice: 'Open windows to let clean, fresh air circulate freely throughout the home.',
          category: 'ventilation',
          status: 'safe',
          icon: <Home className="w-5 h-5 text-emerald-400" />,
        },
        {
          title: 'Mask Usage',
          advice: 'No mask needed. Air quality is clean and poses minimal risk.',
          category: 'mask',
          status: 'safe',
          icon: <Shield className="w-5 h-5 text-emerald-400" />,
        },
        {
          title: 'Sensitive Groups',
          advice: 'Normal precautions. Safe for individuals with asthma, children, and older adults.',
          category: 'sensitive',
          status: 'safe',
          icon: <HeartPulse className="w-5 h-5 text-emerald-400" />,
        },
      ];
    } else if (aqi <= 100) {
      return [
        {
          title: 'Outdoor Activities',
          advice: 'Enjoy outdoor activities. Exceptionally sensitive people should monitor for symptoms.',
          category: 'outdoor',
          status: 'safe',
          icon: <Wind className="w-5 h-5 text-amber-400" />,
        },
        {
          title: 'Home Ventilation',
          advice: 'Open windows freely, especially outside of peak vehicular traffic hours.',
          category: 'ventilation',
          status: 'safe',
          icon: <Home className="w-5 h-5 text-amber-400" />,
        },
        {
          title: 'Mask Usage',
          advice: 'No mask needed for the general public; optional for allergy-prone individuals.',
          category: 'mask',
          status: 'safe',
          icon: <Shield className="w-5 h-5 text-amber-400" />,
        },
        {
          title: 'Sensitive Groups',
          advice: 'Normal precautions. Keep reliever medication accessible if unusually sensitive to ozone or dust.',
          category: 'sensitive',
          status: 'safe',
          icon: <HeartPulse className="w-5 h-5 text-amber-400" />,
        },
      ];
    } else if (aqi <= 150) {
      return [
        {
          title: 'Outdoor Activities',
          advice: 'Limit prolonged outdoor exertion. Sensitive groups should take frequent rest breaks.',
          category: 'outdoor',
          status: 'caution',
          icon: <Wind className="w-5 h-5 text-orange-400" />,
        },
        {
          title: 'Home Ventilation',
          advice: 'Consider closing windows during rush hours and dusty periods to maintain indoor air quality.',
          category: 'ventilation',
          status: 'caution',
          icon: <Home className="w-5 h-5 text-orange-400" />,
        },
        {
          title: 'Mask Usage',
          advice: 'Mask for sensitive groups. Well-fitted N95 masks helpful during prolonged outdoor exposure.',
          category: 'mask',
          status: 'caution',
          icon: <Shield className="w-5 h-5 text-orange-400" />,
        },
        {
          title: 'Sensitive Groups',
          advice: 'Sensitive groups take precautions. Children, elderly, and lung/heart patients should reduce heavy exertion.',
          category: 'sensitive',
          status: 'caution',
          icon: <HeartPulse className="w-5 h-5 text-orange-400" />,
        },
      ];
    } else if (aqi <= 200) {
      return [
        {
          title: 'Outdoor Activities',
          advice: 'Avoid prolonged outdoor exertion. Move fitness routines indoors.',
          category: 'outdoor',
          status: 'danger',
          icon: <Wind className="w-5 h-5 text-red-400" />,
        },
        {
          title: 'Home Ventilation',
          advice: 'Keep windows and doors securely closed. Run HEPA air purifiers inside.',
          category: 'ventilation',
          status: 'danger',
          icon: <Home className="w-5 h-5 text-red-400" />,
        },
        {
          title: 'Mask Usage',
          advice: 'N95 or KN95 respirators recommended for sensitive groups and anyone outdoors for extended periods.',
          category: 'mask',
          status: 'danger',
          icon: <Shield className="w-5 h-5 text-red-400" />,
        },
        {
          title: 'Sensitive Groups',
          advice: 'People with asthma or lung ailments must stay indoors in clean air spaces.',
          category: 'sensitive',
          status: 'danger',
          icon: <HeartPulse className="w-5 h-5 text-red-400" />,
        },
      ];
    } else if (aqi <= 300) {
      return [
        {
          title: 'Outdoor Activities',
          advice: 'Stay indoors. Avoid all outdoor physical activities and unnecessary trips.',
          category: 'outdoor',
          status: 'danger',
          icon: <Wind className="w-5 h-5 text-rose-400" />,
        },
        {
          title: 'Home Ventilation',
          advice: 'Seal windows and doors. Run purifiers continuously on medium/high speed.',
          category: 'ventilation',
          status: 'danger',
          icon: <Home className="w-5 h-5 text-rose-400" />,
        },
        {
          title: 'Mask Usage',
          advice: 'N95 or KN95 respirators strongly recommended for all individuals going outside.',
          category: 'mask',
          status: 'danger',
          icon: <Shield className="w-5 h-5 text-rose-400" />,
        },
        {
          title: 'Sensitive Groups',
          advice: 'Everyone stay indoors. Emergency conditions for vulnerable populations; avoid all exposure.',
          category: 'sensitive',
          status: 'danger',
          icon: <HeartPulse className="w-5 h-5 text-rose-400" />,
        },
      ];
    } else {
      return [
        {
          title: 'Outdoor Activities',
          advice: 'Stay indoors. Avoid all outdoor physical exertion and exposure entirely.',
          category: 'outdoor',
          status: 'danger',
          icon: <AlertTriangle className="w-5 h-5 text-rose-500" />,
        },
        {
          title: 'Home Ventilation',
          advice: 'Seal windows, run purifiers continuously. Do not ventilate with unpurified outdoor air.',
          category: 'ventilation',
          status: 'danger',
          icon: <Home className="w-5 h-5 text-rose-500" />,
        },
        {
          title: 'Mask Usage',
          advice: 'N95 or KN95 respirators strongly recommended for all individuals going outside.',
          category: 'mask',
          status: 'danger',
          icon: <Shield className="w-5 h-5 text-rose-500" />,
        },
        {
          title: 'Sensitive Groups',
          advice: 'Everyone stay indoors. Emergency health warning; seek medical aid if chest tightness develops.',
          category: 'sensitive',
          status: 'danger',
          icon: <HeartPulse className="w-5 h-5 text-rose-500" />,
        },
      ];
    }
  };

  const cards = getGuidance(aqiValue);

  const getStatusBadge = (card: ActionCard) => {
    if (card.status === 'danger') {
      switch (card.category) {
        case 'ventilation':
          return (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-400">
              <Home className="w-3 h-3" /> Adjust
            </span>
          );
        case 'mask':
          return (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-orange-400">
              <Shield className="w-3 h-3" /> Recommended
            </span>
          );
        case 'outdoor':
        case 'sensitive':
        default:
          return (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-rose-400">
              <XCircle className="w-3 h-3" /> Restrict
            </span>
          );
      }
    }

    if (card.status === 'caution') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-400">
          <AlertTriangle className="w-3 h-3" /> Caution
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
        <CheckCircle2 className="w-3 h-3" /> Safe
      </span>
    );
  };

  return (
    <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-zinc-100">
            Health &amp; Exposure Guidance
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            WHO &amp; EPA advisory for current reading ({aqiInfo.category})
          </p>
        </div>
        <span
          className="text-[11px] font-medium px-2.5 py-0.5 rounded-md border self-start sm:self-auto"
          style={{
            backgroundColor: `${aqiInfo.color}15`,
            color: aqiInfo.color,
            borderColor: `${aqiInfo.color}35`,
          }}
        >
          {aqiInfo.category}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((card, idx) => (
          <div
            key={idx}
            className="rounded-lg border border-zinc-800/80 bg-[#09090b]/60 p-4 flex flex-col justify-between space-y-3 hover:border-zinc-700/80 transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-zinc-400 flex-shrink-0">{card.icon}</span>
                <h3 className="text-xs font-semibold text-zinc-100 truncate">{card.title}</h3>
              </div>
              {getStatusBadge(card)}
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              {card.advice}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
